/* Generated from packages/slideware/src/engine/direct-link.ts by scripts/build-direct-asset.sh — do not edit. */
var DL = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
  var direct_link_exports = {};
  __export(direct_link_exports, {
    ANSWER_PREFIX: () => ANSWER_PREFIX,
    DirectLink: () => DirectLink,
    decodeSdp: () => decodeSdp,
    encodeSdp: () => encodeSdp
  });
  const STUN = [{ urls: "stun:stun.l.google.com:19302" }];
  const GATHER_MS = 1800;
  const MAX_CANDIDATES = 5;
  const ANSWER_PREFIX = "SWA:";
  const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const unb64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  function encodeSdp(sdp) {
    const get = (k) => sdp.match(new RegExp(`^a=${k}:(.+)$`, "m"))?.[1].trim() ?? "";
    const ufrag = get("ice-ufrag");
    const pwd = get("ice-pwd");
    const fpHex = (get("fingerprint").split(" ")[1] ?? "").split(":").map((h) => parseInt(h, 16));
    const cands = [];
    for (const line of sdp.split(/\r?\n/)) {
      const m = line.match(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (host|srflx)/i);
      if (!m) continue;
      const [, addr, port, type] = m;
      if (addr.includes(":")) continue;
      const c = `${type === "host" ? "h" : "s"}${addr}_${port}`;
      if (!cands.includes(c)) cands.push(c);
    }
    return ["1", ufrag, pwd, b64url(Uint8Array.from(fpHex)), cands.slice(0, MAX_CANDIDATES).join("~")].join("!");
  }
  function decodeSdp(token, type) {
    const [v, ufrag, pwd, fp, cands = ""] = token.split("!");
    if (v !== "1" || !ufrag || !pwd || !fp) throw new Error("not a Slideware direct-link token");
    const fingerprint = Array.from(unb64url(fp), (b) => b.toString(16).padStart(2, "0").toUpperCase()).join(":");
    const lines = [
      "v=0",
      `o=- ${Date.now()} 2 IN IP4 127.0.0.1`,
      "s=-",
      "t=0 0",
      "a=group:BUNDLE 0",
      "a=msid-semantic: WMS",
      "m=application 9 UDP/DTLS/SCTP webrtc-datachannel",
      "c=IN IP4 0.0.0.0",
      `a=ice-ufrag:${ufrag}`,
      `a=ice-pwd:${pwd}`,
      "a=ice-options:trickle",
      `a=fingerprint:sha-256 ${fingerprint}`,
      `a=setup:${type === "offer" ? "actpass" : "active"}`,
      "a=mid:0",
      "a=sctp-port:5000",
      "a=max-message-size:262144"
    ];
    cands.split("~").filter(Boolean).forEach((c, i) => {
      const host = c[0] === "h";
      const [addr, port] = c.slice(1).split("_");
      const prio = (host ? 2122260223 : 1686052607) - i;
      lines.push(`a=candidate:${i + 1} 1 udp ${prio} ${addr} ${port} typ ${host ? "host" : "srflx raddr 0.0.0.0 rport 0"}`);
    });
    lines.push("a=end-of-candidates");
    return lines.join("\r\n") + "\r\n";
  }
  function gathered(pc) {
    if (pc.iceGatheringState === "complete") return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        pc.removeEventListener("icegatheringstatechange", check);
        resolve();
      };
      const check = () => {
        if (pc.iceGatheringState === "complete") done();
      };
      pc.addEventListener("icegatheringstatechange", check);
      window.setTimeout(done, GATHER_MS);
    });
  }
  class DirectLink {
    constructor(onMessage, onStatus = () => {
    }) {
      this.onMessage = onMessage;
      this.onStatus = onStatus;
    }
    onMessage;
    onStatus;
    status = "off";
    pc = null;
    dc = null;
    set(s) {
      if (this.status === s) return;
      this.status = s;
      this.onStatus(s);
    }
    /** A fresh offer token for the QR. Closes any earlier attempt. */
    async offer() {
      this.close();
      if (typeof RTCPeerConnection === "undefined") return null;
      const pc = new RTCPeerConnection({ iceServers: STUN });
      this.pc = pc;
      const dc = pc.createDataChannel("slideware", { ordered: true });
      this.dc = dc;
      dc.onopen = () => this.set("open");
      dc.onclose = () => {
        if (this.dc === dc) this.set("closed");
      };
      dc.onmessage = (e) => {
        try {
          this.onMessage(JSON.parse(String(e.data)));
        } catch {
        }
      };
      pc.onconnectionstatechange = () => {
        if (this.pc !== pc) return;
        if (pc.connectionState === "failed" || pc.connectionState === "closed") this.set("closed");
      };
      this.set("offering");
      await pc.setLocalDescription(await pc.createOffer());
      await gathered(pc);
      if (this.pc !== pc || !pc.localDescription) return null;
      return encodeSdp(pc.localDescription.sdp);
    }
    /** The phone's answer, read off its screen by the webcam. */
    async accept(answer) {
      const pc = this.pc;
      if (!pc || pc.signalingState !== "have-local-offer") return false;
      const token = answer.startsWith(ANSWER_PREFIX) ? answer.slice(ANSWER_PREFIX.length) : answer;
      try {
        await pc.setRemoteDescription({ type: "answer", sdp: decodeSdp(token, "answer") });
        this.set("connecting");
        return true;
      } catch {
        return false;
      }
    }
    get open() {
      return this.dc?.readyState === "open";
    }
    send(message) {
      if (this.dc?.readyState !== "open") return;
      try {
        this.dc.send(JSON.stringify(message));
      } catch {
      }
    }
    close() {
      const pc = this.pc;
      this.pc = null;
      this.dc?.close();
      this.dc = null;
      pc?.close();
      if (this.status !== "off") this.set("off");
    }
  }
  return __toCommonJS(direct_link_exports);
})();
