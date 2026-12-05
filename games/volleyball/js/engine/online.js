import { COLYSEUS_SERVER_URL, FIXED_ROOM_CODE } from '../config.js';

export function createOnlineManager(callbacks = {}, options = {}) {
  const serverUrl = options.serverUrl || COLYSEUS_SERVER_URL;
  const resolveClientClass = () =>
    options.ClientClass ||
    (typeof window !== 'undefined' && window.Colyseus && window.Colyseus.Client) ||
    null;

  let client = null;
  let room = null;
  let role = null; // 'host' | 'guest' | null
  let roomCode = '';
  let roomMode = 'p2p'; // 'p2p' | 'p2p2v2'
  let connected = false;
  let guestCharCache = 'blaze';
  let lastError = '';
  let entering = false;
  let sessionToken = 0;
  let pingTimer = 0;
  let wakeLock = null;
  let currentRttMs = null;
  const rttHistory = [];

  function getClient() {
    if (!client) {
      const ClientCtor = resolveClientClass();
      if (!ClientCtor) {
        throw new Error('Colyseus Client SDK chưa sẵn sàng');
      }
      client = new ClientCtor(serverUrl);
    }
    return client;
  }

  function recordRtt(sentTs) {
    if (typeof sentTs !== 'number' || !Number.isFinite(sentTs)) return;
    const rtt = Math.max(1, Math.min(9999, Math.round(Date.now() - sentTs)));
    currentRttMs = rtt;
    rttHistory.push(rtt);
    if (rttHistory.length > 3) rttHistory.shift();
    if (callbacks.onPing) {
      callbacks.onPing(rtt, rttHistory.slice());
    }
  }

  function emitStatus(text, isReady = false) {
    if (callbacks.onStatus) {
      callbacks.onStatus(text, { role, roomCode, roomMode, connected, isReady });
    }
  }

  function clearPingTimer() {
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = 0;
    }
  }

  async function requestWakeLock() {
    try {
      if (typeof navigator !== 'undefined' && navigator.wakeLock && !wakeLock) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener?.('release', () => { wakeLock = null; });
      }
    } catch (_) {}
  }

  function releaseWakeLock() {
    if (wakeLock) {
      try { wakeLock.release(); } catch (_) {}
      wakeLock = null;
    }
  }

  function resetLocalState() {
    clearPingTimer();
    releaseWakeLock();
    room = null;
    connected = false;
    role = null;
    roomCode = '';
    currentRttMs = null;
    rttHistory.length = 0;
  }

  function cleanup() {
    sessionToken += 1;
    const prevRoom = room;
    resetLocalState();
    if (prevRoom) {
      try {
        return Promise.resolve(prevRoom.leave()).catch(() => {});
      } catch (_) {}
    }
    return Promise.resolve();
  }

  function startPingLoop(activeRoom, myToken) {
    clearPingTimer();
    pingTimer = setInterval(() => {
      if (myToken !== sessionToken || room !== activeRoom) return;
      try {
        activeRoom.send('ping', { t: Date.now() });
      } catch (_) {}
    }, 2000);
  }

  function notifyPeerJoinedOnce(modeOverride) {
    if (modeOverride === 'p2p' || modeOverride === 'p2p2v2') {
      roomMode = modeOverride;
    }
    const alreadyConnected = connected;
    connected = true;
    if (!alreadyConnected) {
      if (role === 'host') {
        emitStatus(`🎮 Bạn bè đã vào phòng ${roomCode}! Bấm BẮT ĐẦU để chơi.`, true);
      }
      if (callbacks.onPeerJoined) {
        callbacks.onPeerJoined();
      }
    }
  }

  function attachRoom(nextRoom, myToken) {
    nextRoom.onStateChange((state) => {
      if (myToken !== sessionToken || !state) return;
      if (state.mode === 'p2p' || state.mode === 'p2p2v2') {
        roomMode = state.mode;
      }
      if (role === 'host' && !connected && state.guestSessionId) {
        notifyPeerJoinedOnce(state.mode);
      }
      if (callbacks.onServerState) {
        callbacks.onServerState(state);
      }
    });

    nextRoom.onMessage('events', (events) => {
      if (myToken !== sessionToken || !Array.isArray(events)) return;
      if (callbacks.onServerEvents) {
        callbacks.onServerEvents(events);
      }
    });

    nextRoom.onMessage('match_start', (loadout) => {
      if (myToken !== sessionToken) return;
      connected = true;
      if (loadout && (loadout.mode === 'p2p' || loadout.mode === 'p2p2v2')) {
        roomMode = loadout.mode;
      }
      if (callbacks.onMatchStart) {
        callbacks.onMatchStart(loadout);
      }
    });

    nextRoom.onMessage('peer_joined', (info) => {
      if (myToken !== sessionToken) return;
      notifyPeerJoinedOnce(info && info.mode);
    });

    nextRoom.onMessage('peer_left', (info) => {
      if (myToken !== sessionToken) return;
      const isHostLeft = info && info.who === 'host';
      if (isHostLeft) {
        connected = false;
        emitStatus('⚠️ Chủ phòng đã đóng phòng.', false);
        if (callbacks.onDisconnect) callbacks.onDisconnect('host_left');
      } else {
        connected = false;
        emitStatus(`⚠️ Bạn bè đã rời phòng ${roomCode}.`, false);
        if (callbacks.onDisconnect) callbacks.onDisconnect('guest_left');
      }
    });

    nextRoom.onMessage('pong', (msg) => {
      if (myToken !== sessionToken) return;
      recordRtt(msg && msg.t);
    });

    nextRoom.onError((_code, message) => {
      if (myToken !== sessionToken) return;
      emitStatus(`⚠️ Lỗi kết nối phòng: ${message || 'không xác định'}`, false);
    });

    nextRoom.onLeave((code) => {
      if (myToken !== sessionToken) return;
      // 4000/1000 = rời phòng chủ động; mã khác = rớt mạng, thử nối lại
      if (code !== 4000 && code !== 1000 && nextRoom.reconnectionToken) {
        tryReconnect(nextRoom.reconnectionToken, myToken);
        return;
      }
      handleRoomLost();
    });

    function handleRoomLost() {
      const hadConnection = connected || role !== null;
      resetLocalState();
      if (hadConnection) {
        emitStatus('⚠️ Đã rời phòng.', false);
        if (callbacks.onDisconnect) callbacks.onDisconnect('room_left');
      }
    }

    async function tryReconnect(token, tokenSession) {
      clearPingTimer();
      room = null;
      emitStatus('⏳ Mất kết nối, đang nối lại...', false);
      const deadline = Date.now() + 60000;
      let attempts = 0;
      // Luôn thử ít nhất 3 lần, vì iOS đóng băng đồng hồ khi chạy nền
      while (attempts < 3 || Date.now() < deadline) {
        attempts += 1;
        await new Promise((r) => setTimeout(r, 1500));
        if (tokenSession !== sessionToken) return;
        try {
          const again = await getClient().reconnect(token);
          if (tokenSession !== sessionToken) {
            try { await again.leave(); } catch (_) {}
            return;
          }
          room = again;
          attachRoom(again, tokenSession);
          requestWakeLock();
          emitStatus(`✅ Đã nối lại phòng ${roomCode}.`, role === 'host' && connected);
          return;
        } catch (_) {}
      }
      if (tokenSession === sessionToken) handleRoomLost();
    }

    startPingLoop(nextRoom, myToken);
  }

  async function createRoom(hostLoadout = {}) {
    await cleanup();
    const myToken = sessionToken;
    const desiredMode = hostLoadout?.mode === 'p2p2v2' ? 'p2p2v2' : 'p2p';
    role = 'host';
    roomMode = desiredMode;
    emitStatus('⏳ Đang tạo phòng mới...', false);
    requestWakeLock();

    try {
      const cli = getClient();
      const created = await cli.create('volleyball', {
        loadout: { ...hostLoadout, mode: desiredMode }
      });

      if (myToken !== sessionToken) {
        try { await created.leave(); } catch (_) {}
        return null;
      }

      room = created;
      roomCode = created.roomId;
      roomMode = (created.state && created.state.mode === 'p2p2v2') ? 'p2p2v2' : desiredMode;
      connected = false;
      attachRoom(created, myToken);
      if (created.state && callbacks.onServerState) {
        callbacks.onServerState(created.state);
      }

      const modeTag = roomMode === 'p2p2v2' ? '2vs2' : '1v1';
      emitStatus(`✅ Mã phòng ${modeTag}: ${roomCode} — Đang chờ bạn bè vào...`, false);
      return created;
    } catch (err) {
      lastError = String(err && err.message ? err.message : '');
      if (myToken === sessionToken) {
        resetLocalState();
        emitStatus(`❌ Không thể kết nối máy chủ Colyseus (${serverUrl}). Hãy kiểm tra máy chủ đã bật chưa.`, false);
      }
      return null;
    }
  }

  async function joinRoom(rawCode, guestCharId, preferredMode = 'p2p') {
    let rawText = String(rawCode || '').trim();
    let extractedMode = preferredMode;
    if (rawText.includes('room=')) {
      try {
        const u = new URL(rawText);
        rawText = u.searchParams.get('room') || rawText;
        if (u.searchParams.get('mode') === 'p2p2v2') extractedMode = 'p2p2v2';
      } catch (_) {
        const m = rawText.match(/room=([A-Za-z0-9]+)/i);
        if (m) rawText = m[1];
      }
    }
    const clean = rawText.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 10);
    if (!clean) {
      emitStatus('⚠️ Vui lòng nhập mã phòng.', false);
      return null;
    }

    await cleanup();
    const myToken = sessionToken;
    role = 'guest';
    roomCode = clean;
    roomMode = extractedMode === 'p2p2v2' ? 'p2p2v2' : 'p2p';
    guestCharCache = guestCharId || 'blaze';
    emitStatus(`⏳ Đang vào phòng ${clean}...`, false);
    requestWakeLock();

    try {
      const cli = getClient();
      const joined = await cli.joinById(clean, {
        charId: guestCharCache,
        mode: roomMode
      });

      if (myToken !== sessionToken) {
        try { await joined.leave(); } catch (_) {}
        return null;
      }

      room = joined;
      roomCode = joined.roomId || clean;
      if (joined.state && (joined.state.mode === 'p2p' || joined.state.mode === 'p2p2v2')) {
        roomMode = joined.state.mode;
      }
      connected = true;
      attachRoom(joined, myToken);
      if (joined.state && callbacks.onServerState) {
        callbacks.onServerState(joined.state);
      }

      emitStatus(`✅ Đã vào phòng ${roomCode}! Chờ chủ phòng bấm Bắt đầu.`, false);
      return joined;
    } catch (err) {
      if (myToken === sessionToken) {
        resetLocalState();
        const msg = String(err && err.message ? err.message : '');
        lastError = msg;
        if (/not found|locked/i.test(msg)) {
          emitStatus(`❌ Không tìm thấy phòng ${clean}. Hãy kiểm tra lại mã phòng hoặc tạo phòng mới.`, false);
        } else {
          emitStatus(`❌ Không thể kết nối máy chủ Colyseus (${serverUrl}).`, false);
        }
      }
      return null;
    }
  }

  // Vào phòng cố định: có phòng thì vào, chưa có thì tạo (người vào trước làm chủ phòng)
  async function enterRoom(loadout = {}, guestCharId, mode = 'p2p') {
    if (entering) return null;
    entering = true;
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        lastError = '';
        const joined = await joinRoom(FIXED_ROOM_CODE, guestCharId, mode);
        if (joined) return joined;
        if (/locked|full/i.test(lastError)) {
          emitStatus(`⚠️ Phòng ${FIXED_ROOM_CODE} đang đủ người. Chờ khoảng 1 phút rồi thử lại.`, false);
          return null;
        }
        const created = await createRoom({ ...loadout, mode });
        if (created) return created;
        // Hai người bấm cùng lúc: chờ một chút rồi vào lại
        if (!/room_exists/.test(lastError)) return null;
        await new Promise((r) => setTimeout(r, 800));
      }
      return null;
    } finally {
      entering = false;
    }
  }

  function sendInput(inputPacket) {
    if (room && (role === 'host' || role === 'guest')) {
      try {
        room.send('input', inputPacket);
      } catch (_) {}
    }
  }

  function sendGuestChar(charId) {
    guestCharCache = charId;
    if (role === 'guest' && room) {
      try {
        room.send('loadout', { charId });
      } catch (_) {}
    }
  }

  function sendHostLoadout(loadout) {
    if (role === 'host' && room) {
      try {
        room.send('loadout', loadout);
      } catch (_) {}
    }
  }

  function sendMatchStart(loadout) {
    if (role === 'host' && room) {
      try {
        room.send('start', loadout || {});
      } catch (_) {}
    }
  }

  function sendRestart(extra = {}) {
    if (role === 'host' && room) {
      try {
        room.send('restart', extra || {});
      } catch (_) {}
    }
  }

  function sendPause(paused) {
    if (room && (role === 'host' || role === 'guest')) {
      try {
        room.send('pause', { paused: Boolean(paused) });
      } catch (_) {}
    }
  }

  function sendReturnMenu() {
    if (room && (role === 'host' || role === 'guest')) {
      try {
        room.send('return_menu', {});
      } catch (_) {}
    }
  }

  function getInviteUrl() {
    if (!roomCode) return '';
    const modeParam = roomMode === 'p2p2v2' ? '&mode=p2p2v2' : '';
    return `${window.location.origin}${window.location.pathname}?room=${roomCode}${modeParam}`;
  }

  return {
    createRoom,
    joinRoom,
    enterRoom,
    sendInput,
    sendGuestChar,
    sendHostLoadout,
    sendMatchStart,
    sendRestart,
    sendPause,
    sendReturnMenu,
    getInviteUrl,
    getRtt() {
      return { current: currentRttMs, history: rttHistory.slice() };
    },
    getRoom() {
      return room;
    },
    cleanup,
    getState() {
      return { role, roomCode, roomMode, connected, serverUrl };
    }
  };
}
