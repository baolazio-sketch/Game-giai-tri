const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt'
];

const TOPIC_PREFIX = 'av3d/v2/';
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function randomRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function encodeVarInt(num) {
  const out = [];
  let x = num;
  do {
    let digit = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) digit |= 0x80;
    out.push(digit);
  } while (x > 0);
  return out;
}

function encodeUtf8String(str) {
  const bytes = textEncoder.encode(str);
  const out = new Uint8Array(2 + bytes.length);
  out[0] = (bytes.length >> 8) & 0xff;
  out[1] = bytes.length & 0xff;
  out.set(bytes, 2);
  return out;
}

export function encodeMqttConnect(clientId, keepAliveSec = 30) {
  const protoName = encodeUtf8String('MQTT');
  const clientBytes = encodeUtf8String(clientId);
  const varHeaderLen = protoName.length + 4;
  const remLen = varHeaderLen + clientBytes.length;
  const remBytes = encodeVarInt(remLen);
  const pkt = new Uint8Array(1 + remBytes.length + remLen);
  let o = 0;
  pkt[o++] = 0x10; // CONNECT
  for (const b of remBytes) pkt[o++] = b;
  pkt.set(protoName, o); o += protoName.length;
  pkt[o++] = 0x04; // MQTT 3.1.1
  pkt[o++] = 0x02; // Clean session
  pkt[o++] = (keepAliveSec >> 8) & 0xff;
  pkt[o++] = keepAliveSec & 0xff;
  pkt.set(clientBytes, o);
  return pkt;
}

export function encodeMqttSubscribe(packetId, topic) {
  const topicBytes = encodeUtf8String(topic);
  const remLen = 2 + topicBytes.length + 1;
  const remBytes = encodeVarInt(remLen);
  const pkt = new Uint8Array(1 + remBytes.length + remLen);
  let o = 0;
  pkt[o++] = 0x82; // SUBSCRIBE (QoS 1 flag required by spec)
  for (const b of remBytes) pkt[o++] = b;
  pkt[o++] = (packetId >> 8) & 0xff;
  pkt[o++] = packetId & 0xff;
  pkt.set(topicBytes, o); o += topicBytes.length;
  pkt[o++] = 0x00; // Requested QoS 0
  return pkt;
}

export function encodeMqttPublish(topic, payloadStr, retain = false) {
  const topicBytes = encodeUtf8String(topic);
  const payloadBytes = textEncoder.encode(payloadStr);
  const remLen = topicBytes.length + payloadBytes.length;
  const remBytes = encodeVarInt(remLen);
  const pkt = new Uint8Array(1 + remBytes.length + remLen);
  let o = 0;
  pkt[o++] = retain ? 0x31 : 0x30; // PUBLISH QoS 0 (+ RETAIN bit if true)
  for (const b of remBytes) pkt[o++] = b;
  pkt.set(topicBytes, o); o += topicBytes.length;
  pkt.set(payloadBytes, o);
  return pkt;
}

export function createMqttParser(onPacket) {
  let buf = new Uint8Array(0);

  return function push(chunk) {
    const incoming = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
    const merged = new Uint8Array(buf.length + incoming.length);
    merged.set(buf, 0);
    merged.set(incoming, buf.length);
    buf = merged;

    while (buf.length >= 2) {
      let multiplier = 1;
      let remLen = 0;
      let idx = 1;
      let complete = false;
      while (idx < buf.length && idx <= 4) {
        const byte = buf[idx++];
        remLen += (byte & 0x7f) * multiplier;
        if ((byte & 0x80) === 0) {
          complete = true;
          break;
        }
        multiplier *= 128;
      }
      if (!complete) break;
      const totalLen = idx + remLen;
      if (buf.length < totalLen) break;

      const header = buf[0];
      const type = header >> 4;
      const flags = header & 0x0f;
      const body = buf.subarray(idx, totalLen);
      buf = buf.subarray(totalLen);

      if (type === 2) {
        // CONNACK
        onPacket({ type: 'connack', returnCode: body[1] });
      } else if (type === 3) {
        // PUBLISH
        const tLen = (body[0] << 8) | body[1];
        const topic = textDecoder.decode(body.subarray(2, 2 + tLen));
        const qos = (flags >> 1) & 0x03;
        const pStart = 2 + tLen + (qos > 0 ? 2 : 0);
        const payload = textDecoder.decode(body.subarray(pStart));
        onPacket({ type: 'publish', topic, payload });
      }
    }
  };
}

function connectMqttWs(url, subTopics, handlers) {
  return new Promise((resolve, reject) => {
    let ws = null;
    let settled = false;
    let pingTimer = 0;
    let connectTimeout = 0;
    const clientId = 'av3d_' + Math.random().toString(36).slice(2, 10);
    const topics = Array.isArray(subTopics) ? subTopics : [subTopics];

    function clearTimers() {
      if (pingTimer) { clearInterval(pingTimer); pingTimer = 0; }
      if (connectTimeout) { clearTimeout(connectTimeout); connectTimeout = 0; }
    }

    try {
      ws = new WebSocket(url, 'mqtt');
      ws.binaryType = 'arraybuffer';
    } catch (err) {
      reject(err);
      return;
    }

    const parse = createMqttParser((pkt) => {
      if (pkt.type === 'connack') {
        if (pkt.returnCode === 0 && !settled) {
          settled = true;
          clearTimeout(connectTimeout);
          connectTimeout = 0;
          topics.forEach((t, idx) => {
            ws.send(encodeMqttSubscribe(idx + 1, t));
          });
          pingTimer = setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              ws.send(new Uint8Array([0xc0, 0x00])); // PINGREQ
            }
          }, 15000);
          resolve({
            publish(topic, obj, retain = false) {
              if (ws && ws.readyState === WebSocket.OPEN) {
                ws.send(encodeMqttPublish(topic, JSON.stringify(obj), retain));
              }
            },
            clearRetained(topic) {
              if (ws && ws.readyState === WebSocket.OPEN) {
                ws.send(encodeMqttPublish(topic, '', true));
              }
            },
            isOpen() {
              return Boolean(ws && ws.readyState === WebSocket.OPEN);
            },
            close() {
              clearTimers();
              if (ws) {
                try {
                  if (ws.readyState === WebSocket.OPEN) ws.send(new Uint8Array([0xe0, 0x00]));
                  ws.close();
                } catch (_) {}
                ws = null;
              }
            }
          });
        } else if (!settled) {
          settled = true;
          clearTimers();
          try { ws.close(); } catch (_) {}
          reject(new Error('CONNACK error ' + pkt.returnCode));
        }
      } else if (pkt.type === 'publish' && handlers.onMessage) {
        if (!pkt.payload) return;
        try {
          const parsed = JSON.parse(pkt.payload);
          handlers.onMessage(parsed, pkt.topic);
        } catch (_) {}
      }
    });

    connectTimeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        clearTimers();
        try { ws.close(); } catch (_) {}
        reject(new Error('WS timeout'));
      }
    }, 5500);

    ws.onopen = () => {
      try {
        ws.send(encodeMqttConnect(clientId, 30));
      } catch (err) {
        if (!settled) {
          settled = true;
          clearTimers();
          reject(err);
        }
      }
    };

    ws.onmessage = (ev) => {
      if (ev.data instanceof ArrayBuffer) {
        parse(new Uint8Array(ev.data));
      } else if (ev.data && typeof ev.data.arrayBuffer === 'function') {
        ev.data.arrayBuffer().then((ab) => parse(new Uint8Array(ab))).catch(() => {});
      }
    };

    ws.onerror = () => {
      if (!settled) {
        settled = true;
        clearTimers();
        reject(new Error('WS error'));
      }
    };

    ws.onclose = () => {
      clearTimers();
      if (!settled) {
        settled = true;
        reject(new Error('WS closed'));
      } else if (handlers.onClose) {
        handlers.onClose();
      }
    };
  });
}

export function createOnlineManager(callbacks = {}, options = {}) {
  const connectTransport = options.connectTransport || connectMqttWs;
  let client = null;
  let role = null; // 'host' | 'guest' | null
  let roomCode = '';
  let roomMode = 'p2p'; // 'p2p' | 'p2p2v2'
  let brokerIdx = 0;
  let connected = false;
  let latestHostLoadout = null;
  let guestCharCache = 'blaze';
  let sessionToken = 0;
  let guestId = '';
  let lastPeerSeenAt = 0;
  let heartbeatTimer = 0;
  let joinPollTimer = 0;
  let wakeLock = null;
  let currentRttMs = null;
  const rttHistory = [];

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

  function topicH2G(code = roomCode) { return `${TOPIC_PREFIX}${code}/h2g`; }
  function topicG2H(code = roomCode) { return `${TOPIC_PREFIX}${code}/g2h`; }
  function topicHostMeta(code = roomCode) { return `${TOPIC_PREFIX}${code}/host`; }
  function topicGuestMeta(code = roomCode) { return `${TOPIC_PREFIX}${code}/guest`; }

  function emitStatus(text, isReady = false) {
    if (callbacks.onStatus) {
      callbacks.onStatus(text, { role, roomCode, roomMode, brokerIdx, connected, isReady });
    }
  }

  function clearLoops() {
    if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = 0; }
    if (joinPollTimer) { clearInterval(joinPollTimer); joinPollTimer = 0; }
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

  function handleHostMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'join') {
      // Ignore stale retained join messages older than 10 minutes
      if (msg.ts && Math.abs(Date.now() - msg.ts) > 600000) return;
      if (connected && guestId && msg.guestId && msg.guestId !== guestId) return;
      guestId = msg.guestId || 'guest';
      lastPeerSeenAt = Date.now();
      const wasConnected = connected;
      connected = true;
      if (msg.charId && callbacks.onGuestLoadout) {
        callbacks.onGuestLoadout(msg.charId);
      }
      if (client && client.isOpen()) {
        client.publish(topicH2G(), { type: 'welcome', loadout: latestHostLoadout });
      }
      if (!wasConnected) {
        emitStatus(`🎮 Bạn bè đã vào phòng ${roomCode}! Bấm BẮT ĐẦU để chơi.`, true);
        if (callbacks.onPeerJoined) callbacks.onPeerJoined();
      }
    } else if (msg.type === 'guest_char') {
      lastPeerSeenAt = Date.now();
      if (callbacks.onGuestLoadout) callbacks.onGuestLoadout(msg.charId);
    } else if (msg.type === 'input') {
      lastPeerSeenAt = Date.now();
      if (callbacks.onGuestInput) callbacks.onGuestInput(msg.input);
    } else if (msg.type === 'guest_hit') {
      lastPeerSeenAt = Date.now();
      if (callbacks.onGuestHit) callbacks.onGuestHit(msg.hit);
    } else if (msg.type === 'guest_ping') {
      lastPeerSeenAt = Date.now();
      if (typeof msg.t === 'number' && client && client.isOpen()) {
        client.publish(topicH2G(), { type: 'host_pong', t: msg.t });
      }
    } else if (msg.type === 'guest_pong') {
      lastPeerSeenAt = Date.now();
      recordRtt(msg.t);
    } else if (msg.type === 'guest_leave') {
      if (connected) {
        connected = false;
        guestId = '';
        emitStatus(`⚠️ Bạn bè đã rời phòng ${roomCode}.`, false);
        if (callbacks.onDisconnect) callbacks.onDisconnect('guest_left');
      }
    }
  }

  function handleGuestMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'host_ready') {
      if (msg.ts && Math.abs(Date.now() - msg.ts) > 600000) return;
      lastPeerSeenAt = Date.now();
      const firstJoin = !connected;
      connected = true;
      if (joinPollTimer) { clearInterval(joinPollTimer); joinPollTimer = 0; }
      if (msg.loadout && msg.loadout.mode === 'p2p2v2') roomMode = 'p2p2v2';
      if (callbacks.onHostWelcome && msg.loadout) callbacks.onHostWelcome(msg.loadout);
      if (firstJoin) {
        emitStatus(`✅ Đã vào phòng ${roomCode}! Chờ chủ phòng bấm Bắt đầu.`, false);
      }
      return;
    }
    lastPeerSeenAt = Date.now();
    if (msg.type === 'welcome') {
      const firstJoin = !connected;
      connected = true;
      if (joinPollTimer) { clearInterval(joinPollTimer); joinPollTimer = 0; }
      if (msg.loadout && msg.loadout.mode === 'p2p2v2') roomMode = 'p2p2v2';
      if (callbacks.onHostWelcome) callbacks.onHostWelcome(msg.loadout);
      if (firstJoin) {
        emitStatus(`✅ Đã vào phòng ${roomCode}! Chờ chủ phòng bấm Bắt đầu.`, false);
      }
    } else if (msg.type === 'start') {
      connected = true;
      if (joinPollTimer) { clearInterval(joinPollTimer); joinPollTimer = 0; }
      if (callbacks.onMatchStart) callbacks.onMatchStart(msg.loadout);
    } else if (msg.type === 'snapshot') {
      if (callbacks.onSnapshot) callbacks.onSnapshot(msg.s, msg.events || []);
    } else if (msg.type === 'host_ping') {
      if (typeof msg.t === 'number' && client && client.isOpen()) {
        client.publish(topicG2H(), { type: 'guest_pong', t: msg.t, guestId });
      }
    } else if (msg.type === 'host_pong') {
      recordRtt(msg.t);
    } else if (msg.type === 'host_close') {
      if (connected) {
        connected = false;
        emitStatus('⚠️ Chủ phòng đã đóng phòng.', false);
        if (callbacks.onDisconnect) callbacks.onDisconnect('host_left');
      }
    }
  }

  async function openSocketWithFallback(subTopics, preferredIdx, onMessage, onClose) {
    const order = [];
    if (Number.isInteger(preferredIdx) && preferredIdx >= 0 && preferredIdx < BROKERS.length) {
      order.push(preferredIdx);
    }
    for (let i = 0; i < BROKERS.length; i++) {
      if (!order.includes(i)) order.push(i);
    }
    for (const idx of order) {
      try {
        const cli = await connectTransport(BROKERS[idx], subTopics, { onMessage, onClose });
        return { cli, idx };
      } catch (_) {}
    }
    return null;
  }

  async function reconnectHost(myToken, force = false) {
    if (myToken !== sessionToken || role !== 'host' || !roomCode) return;
    if (!force && client && client.isOpen()) return;
    if (client) {
      client.close();
      client = null;
    }
    try {
      const res = await openSocketWithFallback(
        [topicG2H(roomCode), topicGuestMeta(roomCode)],
        brokerIdx,
        handleHostMessage,
        () => {
          if (myToken === sessionToken && role === 'host') {
            setTimeout(() => reconnectHost(myToken, true), 1200);
          }
        }
      );
      if (!res || myToken !== sessionToken) {
        res?.cli.close();
        return;
      }
      client = res.cli;
      brokerIdx = res.idx;
      client.publish(topicHostMeta(roomCode), { type: 'host_ready', loadout: latestHostLoadout, ts: Date.now() }, true);
      client.publish(topicH2G(roomCode), { type: 'host_ping', t: Date.now() });
    } catch (_) {}
  }

  /**
   * Non-destructive Guest reconnect (P1): reopens socket with the SAME guestId
   * and roomCode without sending guest_leave or clearing retained state so an
   * active match is never aborted when Guest switches apps/tabs on mobile.
   */
  async function reconnectGuest(myToken, force = false) {
    if (myToken !== sessionToken || role !== 'guest' || !roomCode) return;
    if (!force && client && client.isOpen()) return;
    if (client) {
      client.close();
      client = null;
    }
    try {
      const res = await openSocketWithFallback(
        [topicH2G(roomCode), topicHostMeta(roomCode)],
        brokerIdx,
        handleGuestMessage,
        () => {
          if (myToken === sessionToken && role === 'guest') {
            setTimeout(() => reconnectGuest(myToken, true), 1200);
          }
        }
      );
      if (!res || myToken !== sessionToken) {
        res?.cli.close();
        return;
      }
      client = res.cli;
      brokerIdx = res.idx;
      client.publish(topicG2H(roomCode), { type: 'guest_ping', guestId, t: Date.now() });
      if (!connected) {
        const joinPayload = { type: 'join', guestId, charId: guestCharCache, ts: Date.now() };
        client.publish(topicGuestMeta(roomCode), joinPayload, true);
        client.publish(topicG2H(roomCode), joinPayload, false);
      }
    } catch (_) {}
  }

  function onVisibilityChange() {
    if (typeof document !== 'undefined' && !document.hidden) {
      // Mobile browsers often leave zombie half-open sockets after switching to Zalo/Messenger -> force clean reconnect
      if (role === 'host' && roomCode) {
        requestWakeLock();
        reconnectHost(sessionToken, true);
      } else if (role === 'guest' && roomCode) {
        requestWakeLock();
        reconnectGuest(sessionToken, true);
      }
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  function cleanup(notifyPeer = false) {
    sessionToken += 1;
    clearLoops();
    releaseWakeLock();
    if (notifyPeer && client && client.isOpen() && roomCode) {
      try {
        if (role === 'host') {
          client.clearRetained(topicHostMeta());
          client.clearRetained(topicGuestMeta());
          client.publish(topicH2G(), { type: 'host_close' });
        } else if (role === 'guest') {
          client.clearRetained(topicGuestMeta());
          client.publish(topicG2H(), { type: 'guest_leave', guestId });
        }
      } catch (_) {}
    }
    if (client) {
      client.close();
      client = null;
    }
    connected = false;
    role = null;
    roomCode = '';
    guestId = '';
    currentRttMs = null;
    rttHistory.length = 0;
  }

  async function createRoom(hostLoadout) {
    cleanup(true);
    const myToken = sessionToken;
    role = 'host';
    roomMode = hostLoadout?.mode === 'p2p2v2' ? 'p2p2v2' : 'p2p';
    roomCode = randomRoomCode();
    latestHostLoadout = { ...hostLoadout, mode: roomMode };
    emitStatus(`⏳ Đang tạo phòng ${roomCode}...`, false);
    requestWakeLock();

    const res = await openSocketWithFallback(
      [topicG2H(roomCode), topicGuestMeta(roomCode)],
      0,
      handleHostMessage,
      () => {
        if (myToken === sessionToken && role === 'host') {
          setTimeout(() => reconnectHost(myToken, true), 1200);
        }
      }
    );

    if (myToken !== sessionToken) {
      res?.cli.close();
      return;
    }
    if (!res) {
      emitStatus('❌ Mạng hiện tại đang chặn cổng WebSocket (8084/8884/8081). Hãy thử đổi WiFi/4G hoặc dùng máy chủ cổng 443.', false);
      return;
    }

    client = res.cli;
    brokerIdx = res.idx;
    // Publish retained room announcement so Guest sees room immediately even if Host switches to Zalo/Messenger
    client.publish(topicHostMeta(roomCode), { type: 'host_ready', loadout: latestHostLoadout, ts: Date.now() }, true);
    const modeTag = roomMode === 'p2p2v2' ? '2vs2' : '1v1';
    emitStatus(`✅ Mã phòng ${modeTag}: ${roomCode} — Đang chờ bạn bè vào...`, false);

    heartbeatTimer = setInterval(() => {
      if (myToken !== sessionToken) return;
      if (client && client.isOpen()) {
        client.publish(topicH2G(roomCode), { type: 'host_ping', t: Date.now() });
      }
      if (connected && lastPeerSeenAt > 0 && Date.now() - lastPeerSeenAt > 60000) {
        connected = false;
        guestId = '';
        emitStatus(`⚠️ Bạn bè bị mất kết nối khỏi phòng ${roomCode}.`, false);
        if (callbacks.onDisconnect) callbacks.onDisconnect('guest_timeout');
      }
    }, 2000);
  }

  async function joinRoom(rawCode, guestCharId, preferredMode = 'p2p', preferredBroker = null) {
    let rawText = String(rawCode || '').trim();
    let extractedBroker = preferredBroker;
    let extractedMode = preferredMode;
    if (rawText.includes('room=')) {
      try {
        const u = new URL(rawText);
        rawText = u.searchParams.get('room') || rawText;
        if (u.searchParams.has('b')) extractedBroker = u.searchParams.get('b');
        if (u.searchParams.get('mode') === 'p2p2v2') extractedMode = 'p2p2v2';
      } catch (_) {
        const m = rawText.match(/room=([A-Za-z0-9]+)/i);
        if (m) rawText = m[1];
      }
    }
    const clean = rawText.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 10);
    if (!clean) {
      emitStatus('⚠️ Vui lòng nhập mã phòng.', false);
      return;
    }

    cleanup(true);
    const myToken = sessionToken;
    role = 'guest';
    roomCode = clean;
    roomMode = extractedMode === 'p2p2v2' ? 'p2p2v2' : 'p2p';
    guestCharCache = guestCharId || 'blaze';
    guestId = 'g_' + Math.random().toString(36).slice(2, 8);
    emitStatus(`⏳ Đang vào phòng ${clean}...`, false);
    requestWakeLock();

    const parsedBroker = Number.isInteger(Number(extractedBroker)) && extractedBroker !== null && extractedBroker !== ''
      ? Number(extractedBroker)
      : null;

    const tryOrder = parsedBroker !== null && parsedBroker >= 0 && parsedBroker < BROKERS.length
      ? [parsedBroker]
      : [0, 1, 2];

    let anyBrokerOpened = false;

    for (let idxPos = 0; idxPos < tryOrder.length; idxPos++) {
      if (myToken !== sessionToken || connected) return;
      const bIdx = tryOrder[idxPos];
      if (idxPos > 0) {
        emitStatus(`🔄 Đang tìm phòng ${clean} trên máy chủ dự phòng (${idxPos + 1}/${tryOrder.length})...`, false);
      }

      let cli = null;
      try {
        cli = await connectTransport(BROKERS[bIdx], [topicH2G(clean), topicHostMeta(clean)], {
          onMessage: handleGuestMessage,
          onClose: () => {
            if (myToken === sessionToken && role === 'guest') {
              setTimeout(() => reconnectGuest(myToken, true), 1200);
            }
          }
        });
        anyBrokerOpened = true;
      } catch (_) {
        continue;
      }

      if (myToken !== sessionToken) {
        cli.close();
        return;
      }

      if (client) client.close();
      client = cli;
      brokerIdx = bIdx;

      const sendJoin = () => {
        if (client && client.isOpen() && !connected) {
          const joinPayload = { type: 'join', guestId, charId: guestCharCache, ts: Date.now() };
          client.publish(topicGuestMeta(clean), joinPayload, true);
          client.publish(topicG2H(clean), joinPayload, false);
        }
      };

      sendJoin();
      let polls = 0;
      const maxPolls = tryOrder.length === 1 ? 15 : 5;
      await new Promise((resolve) => {
        joinPollTimer = setInterval(() => {
          if (myToken !== sessionToken || connected) {
            clearInterval(joinPollTimer);
            joinPollTimer = 0;
            resolve();
            return;
          }
          polls += 1;
          if (polls >= maxPolls) {
            clearInterval(joinPollTimer);
            joinPollTimer = 0;
            resolve();
            return;
          }
          sendJoin();
        }, 1100);
      });

      if (connected) {
        // Re-announce join so Host receives it immediately once awake
        const joinPayload = { type: 'join', guestId, charId: guestCharCache, ts: Date.now() };
        client.publish(topicGuestMeta(clean), joinPayload, true);
        client.publish(topicG2H(clean), joinPayload, false);
        client.publish(topicG2H(clean), { type: 'guest_ping', guestId, t: Date.now() });

        heartbeatTimer = setInterval(() => {
          if (myToken !== sessionToken || !connected) return;
          if (client && client.isOpen()) {
            client.publish(topicG2H(clean), { type: 'guest_ping', guestId, t: Date.now() });
          }
        }, 2000);
        return;
      }
    }

    if (myToken === sessionToken && !connected) {
      if (!anyBrokerOpened) {
        emitStatus('❌ Mạng của bạn đang chặn cổng WebSocket (8084/8884/8081). Hãy thử đổi WiFi/4G.', false);
      } else {
        emitStatus(`❌ Không tìm thấy phòng ${clean}. Hãy kiểm tra lại mã phòng hoặc tạo phòng mới.`, false);
      }
    }
  }

  function sendGuestChar(charId) {
    guestCharCache = charId;
    if (role === 'guest' && connected && client && client.isOpen()) {
      client.publish(topicG2H(), { type: 'guest_char', charId });
    }
  }

  function sendGuestInput(input) {
    if (role === 'guest' && connected && client && client.isOpen()) {
      client.publish(topicG2H(), { type: 'input', input });
    }
  }

  function sendGuestHit(hit) {
    if (role === 'guest' && connected && client && client.isOpen()) {
      client.publish(topicG2H(), { type: 'guest_hit', hit });
    }
  }

  function sendMatchStart(loadout) {
    latestHostLoadout = { ...loadout };
    if (role === 'host' && connected && client && client.isOpen()) {
      client.publish(topicH2G(), { type: 'start', loadout });
    }
  }

  function sendHostLoadout(loadout) {
    latestHostLoadout = { ...loadout };
    if (role === 'host' && connected && client && client.isOpen()) {
      client.publish(topicH2G(), { type: 'welcome', loadout });
    }
  }

  function sendSnapshot(snapshot, events = []) {
    if (role === 'host' && connected && client && client.isOpen()) {
      client.publish(topicH2G(), { type: 'snapshot', s: snapshot, events });
    }
  }

  function getInviteUrl() {
    if (!roomCode) return '';
    const modeParam = roomMode === 'p2p2v2' ? '&mode=p2p2v2' : '';
    return `${window.location.origin}${window.location.pathname}?room=${roomCode}${modeParam}&b=${brokerIdx}`;
  }

  return {
    createRoom,
    joinRoom,
    reconnectGuest: () => reconnectGuest(sessionToken, true),
    handleVisibilityResume: onVisibilityChange,
    sendGuestChar,
    sendGuestInput,
    sendGuestHit,
    sendMatchStart,
    sendHostLoadout,
    sendSnapshot,
    getInviteUrl,
    getRtt() {
      return { current: currentRttMs, history: rttHistory.slice() };
    },
    cleanup,
    getState() {
      return { role, roomCode, roomMode, brokerIdx, connected, guestId };
    }
  };
}
