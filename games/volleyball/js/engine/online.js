const PEER_PREFIX = 'arcade-volley-3d-';
const PEER_CONFIG = {
  debug: 0,
  pingInterval: 4000,
  config: {
    iceCandidatePoolSize: 4,
    iceTransportPolicy: 'all',
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:global.stun.twilio.com:3478' },
      {
        urls: [
          'turn:openrelay.metered.ca:80',
          'turn:openrelay.metered.ca:80?transport=tcp',
          'turn:openrelay.metered.ca:443',
          'turns:openrelay.metered.ca:443?transport=tcp'
        ],
        username: 'openrelayproject',
        credential: 'openrelayproject'
      }
    ]
  }
};

function randomRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Failed to load ' + src));
    document.head.appendChild(s);
  });
}

export function createOnlineManager(callbacks = {}) {
  let peer = null;
  let conn = null;
  let role = null; // 'host' | 'guest' | null
  let roomCode = '';
  let roomMode = 'p2p'; // 'p2p' | 'p2p2v2'
  let connected = false;
  let openTimeoutId = 0;
  let wakeLock = null;
  let retryCancelled = false;

  function emitStatus(text, isReady = false) {
    if (callbacks.onStatus) callbacks.onStatus(text, { role, roomCode, roomMode, connected, isReady });
  }

  function clearOpenTimeout() {
    if (openTimeoutId) {
      clearTimeout(openTimeoutId);
      openTimeoutId = 0;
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

  function onHostVisibility() {
    if (typeof document !== 'undefined' && !document.hidden && role === 'host') {
      requestWakeLock();
      if (peer && !peer.destroyed && peer.disconnected) {
        try { peer.reconnect(); } catch (_) {}
      }
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onHostVisibility);
  }

  function cleanup() {
    retryCancelled = true;
    clearOpenTimeout();
    releaseWakeLock();
    connected = false;
    if (conn) {
      try { conn.close(); } catch (_) {}
      conn = null;
    }
    if (peer) {
      try { peer.destroy(); } catch (_) {}
      peer = null;
    }
    role = null;
    roomCode = '';
  }

  async function ensurePeerJs() {
    if (typeof window.Peer !== 'undefined') return true;
    const cdns = [
      'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
      'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js'
    ];
    for (const url of cdns) {
      try {
        await loadScript(url);
        if (typeof window.Peer !== 'undefined') return true;
      } catch (_) {}
    }
    emitStatus('⚠️ Không tải được thư viện P2P. Kiểm tra mạng hoặc tắt trình chặn script.', false);
    return false;
  }

  async function createRoom(hostLoadout) {
    emitStatus('⏳ Đang khởi tạo kết nối P2P...', false);
    const ok = await ensurePeerJs();
    if (!ok) return;

    cleanup();
    retryCancelled = false;
    role = 'host';
    roomMode = hostLoadout?.mode === 'p2p2v2' ? 'p2p2v2' : 'p2p';
    roomCode = randomRoomCode();
    emitStatus(`⏳ Đang tạo phòng ${roomCode}...`, false);
    requestWakeLock();

    try {
      peer = new window.Peer(PEER_PREFIX + roomCode, PEER_CONFIG);
    } catch (err) {
      emitStatus(`❌ Không thể khởi tạo phòng: ${err.message || err}`, false);
      return;
    }

    openTimeoutId = setTimeout(() => {
      if (peer && !peer.open) {
        emitStatus('⚠️ Kết nối máy chủ tạo phòng quá lâu. Vui lòng bấm Tạo phòng lại.', false);
      }
    }, 12000);

    peer.on('open', () => {
      clearOpenTimeout();
      const modeTag = roomMode === 'p2p2v2' ? '2vs2' : '1v1';
      emitStatus(`✅ Mã phòng ${modeTag}: ${roomCode} — Đang chờ bạn bè vào... (Giữ màn hình mở)`, false);
    });

    peer.on('connection', (incoming) => {
      if (conn && conn.open) {
        incoming.close();
        return;
      }
      conn = incoming;
      conn.on('open', () => {
        connected = true;
        emitStatus(`🎮 Bạn bè đã vào phòng ${roomCode}! Bấm BẮT ĐẦU để chơi.`, true);
        conn.send({ type: 'welcome', loadout: hostLoadout });
        if (callbacks.onPeerJoined) callbacks.onPeerJoined();
      });
      conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'guest_char' && callbacks.onGuestLoadout) {
          callbacks.onGuestLoadout(msg.charId);
        } else if (msg.type === 'input' && callbacks.onGuestInput) {
          callbacks.onGuestInput(msg.input);
        }
      });
      conn.on('close', () => {
        connected = false;
        conn = null;
        emitStatus(`⚠️ Bạn bè đã rời phòng ${roomCode}.`, false);
        if (callbacks.onDisconnect) callbacks.onDisconnect('guest_left');
      });
    });

    peer.on('disconnected', () => {
      if (peer && !peer.destroyed) {
        try { peer.reconnect(); } catch (_) {}
      }
    });

    peer.on('error', (err) => {
      clearOpenTimeout();
      emitStatus(`❌ Lỗi P2P: ${err.type || err.message || 'Không kết nối được'}`, false);
    });
  }

  function attemptGuestJoin(clean, guestCharId, attempt, maxAttempts) {
    if (retryCancelled || connected) return;
    if (attempt > 1) {
      emitStatus(`🔄 Đang thử kết nối qua máy chủ trung gian (${attempt}/${maxAttempts})...`, false);
    }

    if (conn) {
      try { conn.close(); } catch (_) {}
      conn = null;
    }
    if (peer) {
      try { peer.destroy(); } catch (_) {}
      peer = null;
    }

    try {
      peer = new window.Peer(PEER_CONFIG);
    } catch (err) {
      emitStatus(`❌ Lỗi khởi tạo kết nối: ${err.message || err}`, false);
      return;
    }

    let settled = false;
    const retryOrFail = (reasonType) => {
      if (settled || connected || retryCancelled) return;
      settled = true;
      clearOpenTimeout();
      if (attempt < maxAttempts) {
        setTimeout(() => attemptGuestJoin(clean, guestCharId, attempt + 1, maxAttempts), 900);
      } else if (reasonType === 'peer-unavailable') {
        emitStatus(`❌ Không tìm thấy phòng ${clean}. Kiểm tra lại mã hoặc chủ phòng đã thoát/tắt tab.`, false);
      } else {
        emitStatus(`⚠️ Không thể xuyên mạng (NAT/WebRTC) vào phòng ${clean}. Hãy thử đổi WiFi/4G hoặc tạo phòng mới.`, false);
      }
    };

    openTimeoutId = setTimeout(() => retryOrFail('timeout'), 6500);

    peer.on('open', () => {
      if (settled || retryCancelled) return;
      const outgoing = peer.connect(PEER_PREFIX + clean, { reliable: true });
      conn = outgoing;
      outgoing.on('open', () => {
        settled = true;
        clearOpenTimeout();
        connected = true;
        emitStatus(`✅ Đã vào phòng ${clean}! Chờ chủ phòng bấm Bắt đầu.`, false);
        outgoing.send({ type: 'guest_char', charId: guestCharId });
      });
      outgoing.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'welcome' && callbacks.onHostWelcome) {
          callbacks.onHostWelcome(msg.loadout);
        } else if (msg.type === 'start' && callbacks.onMatchStart) {
          callbacks.onMatchStart(msg.loadout);
        } else if (msg.type === 'snapshot' && callbacks.onSnapshot) {
          callbacks.onSnapshot(msg.s, msg.events || []);
        }
      });
      outgoing.on('close', () => {
        if (!connected) return;
        connected = false;
        conn = null;
        emitStatus('⚠️ Chủ phòng đã đóng kết nối.', false);
        if (callbacks.onDisconnect) callbacks.onDisconnect('host_left');
      });
      outgoing.on('error', () => retryOrFail('conn-error'));
    });

    peer.on('error', (err) => {
      retryOrFail(err?.type || 'error');
    });
  }

  async function joinRoom(rawCode, guestCharId, preferredMode = 'p2p') {
    const clean = String(rawCode || '').trim().toUpperCase();
    if (!clean) {
      emitStatus('⚠️ Vui lòng nhập mã phòng.', false);
      return;
    }
    emitStatus(`⏳ Đang kết nối tới phòng ${clean}...`, false);
    const ok = await ensurePeerJs();
    if (!ok) return;

    cleanup();
    retryCancelled = false;
    role = 'guest';
    roomCode = clean;
    roomMode = preferredMode === 'p2p2v2' ? 'p2p2v2' : 'p2p';
    attemptGuestJoin(clean, guestCharId, 1, 3);
  }

  function sendGuestChar(charId) {
    if (role === 'guest' && conn && conn.open) {
      conn.send({ type: 'guest_char', charId });
    }
  }

  function sendGuestInput(input) {
    if (role === 'guest' && conn && conn.open) {
      conn.send({ type: 'input', input });
    }
  }

  function sendMatchStart(loadout) {
    if (role === 'host' && conn && conn.open) {
      conn.send({ type: 'start', loadout });
    }
  }

  function sendHostLoadout(loadout) {
    if (role === 'host' && conn && conn.open) {
      conn.send({ type: 'welcome', loadout });
    }
  }

  function sendSnapshot(snapshot, events = []) {
    if (role === 'host' && conn && conn.open) {
      conn.send({ type: 'snapshot', s: snapshot, events });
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
    sendGuestChar,
    sendGuestInput,
    sendMatchStart,
    sendHostLoadout,
    sendSnapshot,
    getInviteUrl,
    cleanup,
    getState() {
      return { role, roomCode, roomMode, connected };
    }
  };
}
