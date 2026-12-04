const PEER_PREFIX = 'arcade-volley-3d-';

function randomRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function createOnlineManager(callbacks = {}) {
  let peer = null;
  let conn = null;
  let role = null; // 'host' | 'guest' | null
  let roomCode = '';
  let connected = false;

  function emitStatus(text, isReady = false) {
    if (callbacks.onStatus) callbacks.onStatus(text, { role, roomCode, connected, isReady });
  }

  function cleanup() {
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

  function ensurePeerJs() {
    if (typeof window.Peer === 'undefined') {
      emitStatus('⚠️ Không tải được PeerJS (kiểm tra kết nối mạng).', false);
      return false;
    }
    return true;
  }

  function createRoom(hostLoadout) {
    if (!ensurePeerJs()) return;
    cleanup();
    role = 'host';
    roomCode = randomRoomCode();
    emitStatus(`⏳ Đang tạo phòng ${roomCode}...`, false);

    peer = new window.Peer(PEER_PREFIX + roomCode);
    peer.on('open', () => {
      emitStatus(`✅ Mã phòng: ${roomCode} — Đang chờ bạn bè vào...`, false);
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

    peer.on('error', (err) => {
      emitStatus(`❌ Lỗi P2P: ${err.type || err.message || 'Không kết nối được'}`, false);
    });
  }

  function joinRoom(rawCode, guestCharId) {
    if (!ensurePeerJs()) return;
    const clean = String(rawCode || '').trim().toUpperCase();
    if (!clean) {
      emitStatus('⚠️ Vui lòng nhập mã phòng.', false);
      return;
    }
    cleanup();
    role = 'guest';
    roomCode = clean;
    emitStatus(`⏳ Đang kết nối tới phòng ${clean}...`, false);

    peer = new window.Peer();
    peer.on('open', () => {
      const outgoing = peer.connect(PEER_PREFIX + clean, { reliable: false });
      conn = outgoing;
      outgoing.on('open', () => {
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
        connected = false;
        conn = null;
        emitStatus('⚠️ Chủ phòng đã đóng kết nối.', false);
        if (callbacks.onDisconnect) callbacks.onDisconnect('host_left');
      });
    });

    peer.on('error', (err) => {
      emitStatus(`❌ Lỗi kết nối: ${err.type || err.message || 'Không tìm thấy phòng'}`, false);
    });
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
    return `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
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
      return { role, roomCode, connected };
    }
  };
}
