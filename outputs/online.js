(function () {
  "use strict";

  const Engine = window.SanpiEngine;
  const TOKEN_PREFIX = "sanpi-online-token:";
  const NAME_KEY = "sanpi-online-name";
  const AVATAR_KEY = "sanpi-online-avatar";
  const PREF_KEY = "sanpi-online-preferences";
  const HOST_TOKEN_KEY = "sanpi-online-host-token";
  const IDENTITY_KEY = "sanpi-online-identity-v1";
  const ORIENTATION_KEY = "sanpi-online-orientation";
  const NUMBER_FORMATTER = new Intl.NumberFormat("zh-CN");
  const CLOCK_FORMATTER = new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const DEVICE_USER_AGENT = navigator.userAgent || "";
  const IS_IOS =
    /iPad|iPhone|iPod/i.test(DEVICE_USER_AGENT) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const IS_HARMONY =
    /HarmonyOS|OpenHarmony|ArkWeb/i.test(DEVICE_USER_AGENT) ||
    (/HuaweiBrowser/i.test(DEVICE_USER_AGENT) && /Mobile|Tablet/i.test(DEVICE_USER_AGENT));
  const PREFERS_STATIC_BY_DEFAULT = false;
  const PRESET_AVATARS = [
    { id: "jester", emoji: "🃏", color: "#70435f" },
    { id: "fox", emoji: "🦊", color: "#8d4d2f" },
    { id: "cat", emoji: "🐱", color: "#5a5b78" },
    { id: "tiger", emoji: "🐯", color: "#876231" },
    { id: "rabbit", emoji: "🐰", color: "#795874" },
    { id: "owl", emoji: "🦉", color: "#315d59" },
    { id: "bear", emoji: "🐻", color: "#6b4a31" },
    { id: "wolf", emoji: "🐺", color: "#445462" },
    { id: "panda", emoji: "🐼", color: "#59635d" },
    { id: "lion", emoji: "🦁", color: "#8b5b21" },
  ];
  const ONLINE_LAYOUTS = {
    1: [{ x: 50, y: 18 }],
    2: [
      { x: 17, y: 43 },
      { x: 83, y: 43 },
    ],
    3: [
      { x: 14, y: 48 },
      { x: 50, y: 17 },
      { x: 86, y: 48 },
    ],
    4: [
      { x: 11, y: 57 },
      { x: 26, y: 21 },
      { x: 74, y: 21 },
      { x: 89, y: 57 },
    ],
    5: [
      { x: 10, y: 61 },
      { x: 14, y: 35 },
      { x: 50, y: 16 },
      { x: 86, y: 35 },
      { x: 90, y: 61 },
    ],
    6: [
      { x: 9, y: 63 },
      { x: 10, y: 38 },
      { x: 28, y: 18 },
      { x: 72, y: 18 },
      { x: 90, y: 38 },
      { x: 91, y: 63 },
    ],
    7: [
      { x: 8, y: 68 },
      { x: 8, y: 43 },
      { x: 28, y: 17 },
      { x: 50, y: 13 },
      { x: 72, y: 17 },
      { x: 92, y: 43 },
      { x: 92, y: 68 },
    ],
    8: [
      { x: 8, y: 69 },
      { x: 8, y: 45 },
      { x: 22, y: 20 },
      { x: 42, y: 13 },
      { x: 58, y: 13 },
      { x: 78, y: 20 },
      { x: 92, y: 45 },
      { x: 92, y: 69 },
    ],
    9: [
      { x: 8, y: 70 },
      { x: 7, y: 45 },
      { x: 18, y: 16 },
      { x: 34, y: 14 },
      { x: 50, y: 14 },
      { x: 66, y: 14 },
      { x: 82, y: 16 },
      { x: 93, y: 45 },
      { x: 92, y: 70 },
    ],
  };

  const state = {
    roomCode: null,
    token: null,
    userId: null,
    room: null,
    socket: null,
    reconnectTimer: null,
    reconnectAttempt: 0,
    intentionalClose: false,
    pendingAction: false,
    entryMode: "create",
    hostPortalMode: false,
    hostToken: null,
    hostAuthorized: false,
    opponentDrawerOpen: false,
    mobileToolsOpen: false,
    countdownTimer: null,
    draftAvatars: {
      create: "preset:jester",
      join: "preset:jester",
      rename: "preset:jester",
    },
    identity: null,
    identityUnlocked: false,
    identityVerifyToken: 0,
    pendingProfileUpdate: null,
    orientation: "auto",
    orientationFrame: null,
    preferences: {
      sound: true,
      motion: true,
      performanceMode: PREFERS_STATIC_BY_DEFAULT ? "lite" : "full",
      localChatMuted: false,
    },
    pageHidden: false,
    renderFrame: null,
    activeSocialTab: "equity",
    unreadChat: 0,
    lastPresentationSequence: 0,
    lastPresentationKey: "",
    lastShuffleCeremonyKey: "",
    lastChatMessageId: null,
    pendingChatBubble: null,
    lastTurnAlertSignature: "",
    lastResultSignature: "",
    lastProfileSignature: "",
    lastSeatRosterSignature: "",
    lastHumanRosterSignature: "",
    seatDynamicSignatures: new Map(),
    chatRenderSignature: "",
    equityRenderSignature: "",
    voiceQueue: [],
    voicePlaying: false,

    audioContext: null,
    rewindTickTimer: null,
  };

  const el = {};
  const ids = [
    "loadingScreen",
    "entryScreen",
    "createRoomForm",
    "joinRoomForm",
    "createRoomPanel",
    "joinRoomPanel",
    "joinCode",
    "createName",
    "createSeatCap",
    "createRoomButton",
    "joinName",
    "joinRoomButton",
    "identityGate",
    "identityTitle",
    "identityBadge",
    "identityHint",
    "identityPinField",
    "identityPin",
    "identityProfilePreview",
    "identityAvatarPreview",
    "identityProfileName",
    "identityError",
    "resetIdentityButton",
    "createProfileFields",
    "joinProfileFields",
    "createAvatarPreview",
    "createAvatarFile",
    "createPresetAvatars",
    "joinAvatarPreview",
    "joinAvatarFile",
    "joinPresetAvatars",
    "entryError",
    "hostPrivatePanel",
    "roomScreen",
    "headerRoomCode",
    "connectionBadge",
    "selfProfileAvatar",
    "copyLinkButton",
    "renameButton",
    "onlineSoundToggle",
    "onlineMotionToggle",
    "rulesButton",
    "mobileOrientationButton",
    "mobileToolsButton",
    "leaveRoomButton",
    "lobbyArea",
    "lobbyLead",
    "shareUrlText",
    "copyLinkLargeButton",
    "seatedPlayerCount",
    "seatCapText",
    "lobbyRoomStatus",
    "lobbySeats",
    "spectatorCount",
    "spectatorList",
    "hostHint",
    "lobbyStakeSettings",
    "lobbyStartingChipsInput",
    "lobbyAnteInput",
    "lobbyBetCapInput",
    "saveStakeSettingsButton",
    "lobbyStartButton",
    "lobbyHostTargetSelect",
    "lobbyRemoveButton",
    "transferHostButton",
    "onlineGameArea",
    "onlineTableShell",
    "onlineShuffleCeremony",
    "mobileOpponentsToggle",
    "mobileOpponentSummary",
    "mobileOpponentDetail",
    "mobileOpponentsBackdrop",
    "mobileOpponentCloseButton",
    "onlineTurnAlert",
    "onlineTurnAlertText",
    "onlineGoToActionButton",
    "lookPanel",
    "lookClock",
    "turnReveal",
    "lookNote",
    "lookTitle",
    "lookActions",
    "lookSee",
    "lookBlind",

    "onlineSeatLayer",
    "onlineHumanHandZone",
    "spectatorNotice",
    "onlinePhaseDot",
    "onlinePhaseText",
    "onlinePotAmount",
    "onlineDeckCount",
    "onlineDiscardPile",
    "onlineTableHint",
    "onlineMiniLog",
    "onlineTurnPanel",
    "onlineTurnEyebrow",
    "onlineTurnTitle",
    "onlineTurnDescription",
    "onlineBettingControls",
    "onlineCallNeed",
    "onlinePotOdds",
    "onlineCurrentBet",
    "onlineRaiseControl",
    "onlineRaiseLabel",
    "onlineRaiseValue",
    "onlineRaiseSlider",
    "onlineRaiseInput",
    "onlineRaiseButton",
    "onlineQuickRaises",
    "onlineFoldButton",
    "onlineCallButton",
    "onlineAllInButton",
    "onlineWaitingControls",
    "onlineWaitingTitle",
    "onlineWaitingDescription",
    "hostSkipButton",
    "onlineEarlyFoldButton",
    "onlineResultPanel",
    "onlineResultEyebrow",
    "onlineResultTitle",
    "onlineResultPot",
    "onlineResultAwards",
    "onlineNextHint",
    "onlineResultDetails",
    "onlineResultDetailBody",
    "hostControls",
    "hostPauseButton",
    "hostResumeButton",
    "hostStartNowButton",
    "hostRestartButton",
    "hostTargetSelect",
    "hostRemoveButton",
    "hostTransferButton",
    "nextMatchSettings",
    "nextStartingChipsInput",
    "nextAnteInput",
    "nextBetCapInput",
    "applyNextSettingsButton",
    "onlineRemainingText",
    "onlineStakesText",
    "onlineActionDock",
    "onlineMoreTools",
    "orientationModeSelect",
    "mobileToolsCloseButton",
    "mobileRulesButton",
    "mobileLeaveButton",
    "mobileToolsBackdrop",
    "equityTab",
    "chatTab",
    "chatUnreadBadge",
    "equityPanel",
    "equityHandLabel",
    "equitySample",
    "equityBars",
    "chatPanel",
    "chatDisabledNotice",
    "chatMessages",
    "quickPhraseBar",
    "emoteTarget",
    "chatForm",
    "chatInput",
    "chatSendButton",
    "chatLocalMuteButton",
    "chatStatusText",
    "hostChatControls",
    "chatModerationTarget",
    "hostMuteButton",
    "hostUnmuteButton",
    "hostClearChatButton",
    "hostToggleChatButton",
    "renameDialog",
    "renameForm",
    "renameInput",
    "renameAvatarPreview",
    "renameAvatarFile",
    "renamePresetAvatars",
    "renameError",
    "closeRenameButton",
    "rulesDialog",
    "closeRulesButton",
    "orientationPrompt",
    "orientationPromptTitle",
    "orientationPromptText",
    "orientationAutoButton",
    "onlineToast",
  ];

  function cacheElements() {
    ids.forEach((id) => {
      el[id] = document.getElementById(id);
    });
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function formatNumber(value) {
    return NUMBER_FORMATTER.format(Math.round(Number(value) || 0));
  }

  function formatClock(value) {
    return CLOCK_FORMATTER.format(new Date(value));
  }

  function performanceLite() {
    return state.preferences.performanceMode === "lite" || !state.preferences.motion;
  }

  function scheduleRender() {
    if (state.pageHidden || !state.room) {
      return;
    }
    if (state.renderFrame !== null) {
      return;
    }
    state.renderFrame = window.requestAnimationFrame(() => {
      state.renderFrame = null;
      render();
    });
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function tokenKey(code) {
    return `${TOKEN_PREFIX}${code}`;
  }

  function normalizeIdentityPin(value) {
    return String(value || "")
      .replace(/\D/g, "")
      .slice(0, 6);
  }

  function identityPinIsValid(value) {
    return /^\d{6}$/.test(String(value || ""));
  }

  function bytesToHex(bytes) {
    return Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
  }

  function loadIdentityRecord() {
    try {
      const raw = localStorage.getItem(IDENTITY_KEY);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw);
      if (
        parsed?.version !== 1 ||
        typeof parsed.name !== "string" ||
        !parsed.name.trim() ||
        typeof parsed.avatar !== "string" ||
        typeof parsed.salt !== "string" ||
        typeof parsed.pinHash !== "string"
      ) {
        return null;
      }
      return {
        version: 1,
        salt: parsed.salt,
        pinHash: parsed.pinHash,
        name: parsed.name.trim().slice(0, 12),
        avatar: parsed.avatar || "preset:jester",
        updatedAt: Number(parsed.updatedAt) || Date.now(),
      };
    } catch {
      return null;
    }
  }

  async function hashIdentityPin(pin, salt) {
    if (!window.crypto?.subtle) {
      throw new Error("当前浏览器不支持本地身份验证，请直接填写昵称和头像。");
    }
    const bytes = new TextEncoder().encode(`${salt}:${pin}`);
    const digest = await window.crypto.subtle.digest("SHA-256", bytes);
    return bytesToHex(new Uint8Array(digest));
  }

  function persistIdentity(identity) {
    state.identity = identity;
    state.identityUnlocked = true;
    try {
      localStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
      localStorage.setItem(NAME_KEY, identity.name);
      localStorage.setItem(AVATAR_KEY, identity.avatar);
      return true;
    } catch {
      showToast("本机存储不可用，身份码这次可以使用，但刷新后需要重新设置。");
      return false;
    }
  }

  async function createIdentity(pin, name, avatar) {
    const saltBytes = new Uint8Array(16);
    window.crypto.getRandomValues(saltBytes);
    const salt = bytesToHex(saltBytes);
    return {
      version: 1,
      salt,
      pinHash: await hashIdentityPin(pin, salt),
      name,
      avatar,
      updatedAt: Date.now(),
    };
  }

  function setIdentityError(message) {
    el.identityError.textContent = message || "";
    el.identityError.hidden = !message;
  }

  function applyIdentityToDrafts(identity) {
    state.draftAvatars.create = identity.avatar;
    state.draftAvatars.join = identity.avatar;
    state.draftAvatars.rename = identity.avatar;
    el.createName.value = identity.name;
    el.joinName.value = identity.name;
    renderAvatarPickers();
  }

  function refreshIdentityUi() {
    const hasIdentity = Boolean(state.identity);
    const unlocked = !hasIdentity || state.identityUnlocked;
    const pinValue = normalizeIdentityPin(el.identityPin?.value);
    if (el.identityPin && el.identityPin.value !== pinValue) {
      el.identityPin.value = pinValue;
    }
    el.identityTitle.textContent = !hasIdentity
      ? "设置这台设备的身份"
      : state.identityUnlocked
        ? "本机身份已验证"
        : "输入本机身份码";
    el.identityBadge.textContent = hasIdentity ? "仅保存在本机" : "首次使用 · 请设置";
    el.identityHint.textContent = !hasIdentity
      ? "先设置 6 位数字身份码，再填写昵称和头像；成功进入房间后才会保存。"
      : state.identityUnlocked
        ? "昵称和头像已自动载入，无需重复填写。"
        : "本机已保存身份，输入身份码即可恢复昵称和头像。";
    el.identityPinField.hidden = Boolean(hasIdentity && state.identityUnlocked);
    el.identityProfilePreview.hidden = !(hasIdentity && state.identityUnlocked);
    el.resetIdentityButton.hidden = !hasIdentity || state.identityUnlocked;
    el.createProfileFields.hidden = hasIdentity;
    el.joinProfileFields.hidden = hasIdentity;
    el.createName.required = !hasIdentity;
    el.joinName.required = !hasIdentity;
    el.createRoomButton.disabled = !unlocked || !payloadCanSubmit(pinValue);
    el.joinRoomButton.disabled = !unlocked || !payloadCanSubmit(pinValue);
    if (hasIdentity && state.identityUnlocked) {
      el.identityProfileName.textContent = state.identity.name;
      renderProfileAvatar(el.identityAvatarPreview, state.identity.avatar);
    }
    refreshHostEntryVisibility();
  }

  function payloadCanSubmit(pinValue) {
    return state.identity ? state.identityUnlocked : identityPinIsValid(pinValue);
  }

  async function verifyIdentityPin() {
    const pin = normalizeIdentityPin(el.identityPin.value);
    el.identityPin.value = pin;
    setIdentityError("");
    if (!state.identity || pin.length < 6) {
      refreshIdentityUi();
      return false;
    }
    const verifyToken = ++state.identityVerifyToken;
    el.identityBadge.textContent = "正在验证";
    try {
      const hash = await hashIdentityPin(pin, state.identity.salt);
      if (verifyToken !== state.identityVerifyToken) {
        return false;
      }
      if (hash !== state.identity.pinHash) {
        state.identityUnlocked = false;
        refreshIdentityUi();
        setIdentityError("身份码不正确，请重新输入。");
        el.identityPin.select();
        return false;
      }
      state.identityUnlocked = true;
      applyIdentityToDrafts(state.identity);
      setIdentityError("");
      refreshIdentityUi();
      return true;
    } catch (error) {
      setIdentityError(error.message);
      refreshIdentityUi();
      return false;
    }
  }

  function resetLocalIdentity() {
    if (
      !window.confirm(
        "确认重置本机身份吗？身份码、昵称、头像和所有房间会话都会从本浏览器清除。永久房主链接不会受影响。"
      )
    ) {
      return;
    }
    try {
      const sessionKeys = [];
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index);
        if (key?.startsWith(TOKEN_PREFIX)) {
          sessionKeys.push(key);
        }
      }
      sessionKeys.forEach((key) => localStorage.removeItem(key));
      localStorage.removeItem(IDENTITY_KEY);
      localStorage.removeItem(NAME_KEY);
      localStorage.removeItem(AVATAR_KEY);
    } catch {
      // Clearing memory below still prevents the current page from reusing the profile.
    }
    state.identity = null;
    state.identityUnlocked = false;
    state.identityVerifyToken += 1;
    el.identityPin.value = "";
    state.draftAvatars.create = "preset:jester";
    state.draftAvatars.join = "preset:jester";
    state.draftAvatars.rename = "preset:jester";
    el.createName.value = "";
    el.joinName.value = "";
    renderAvatarPickers();
    setIdentityError("");
    refreshIdentityUi();
    showToast("本机身份已重置");
  }

  function saveSession(code, payload) {
    state.roomCode = code;
    state.token = payload.token;
    state.userId = payload.userId;
    try {
      localStorage.setItem(
        tokenKey(code),
        JSON.stringify({
          token: payload.token,
          userId: payload.userId,
        })
      );
    } catch {
      showToast("浏览器存储不可用，刷新后需要重新加入房间。");
    }
  }

  function loadSession(code) {
    try {
      const raw = localStorage.getItem(tokenKey(code));
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw);
      if (!parsed.token || !parsed.userId) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  function removeSession(code) {
    try {
      localStorage.removeItem(tokenKey(code));
    } catch {
      // Storage may be disabled; leaving still terminates the socket.
    }
  }

  async function requestJson(path, body) {
    const response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body || {}),
    });
    let payload = {};
    try {
      payload = await response.json();
    } catch {
      payload = {};
    }
    if (!response.ok) {
      const error = new Error(payload.error || `请求失败（${response.status}）`);
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  function routeCode() {
    const match = location.pathname.match(/^\/room\/([A-Z0-9]{6})\/?$/);
    return match ? match[1] : null;
  }

  function loadPreferredName() {
    try {
      return localStorage.getItem(NAME_KEY) || "";
    } catch {
      return "";
    }
  }

  function loadPreferredAvatar() {
    try {
      return localStorage.getItem(AVATAR_KEY) || "preset:jester";
    } catch {
      return "preset:jester";
    }
  }

  function loadHostToken() {
    try {
      return localStorage.getItem(HOST_TOKEN_KEY) || null;
    } catch {
      return null;
    }
  }

  function saveHostToken(token) {
    state.hostToken = token;
    try {
      localStorage.setItem(HOST_TOKEN_KEY, token);
    } catch {
      // The current link still works until the page is closed.
    }
  }

  function rememberName(name) {
    try {
      localStorage.setItem(NAME_KEY, name);
      if (state.identity) {
        state.identity = {
          ...state.identity,
          name,
          updatedAt: Date.now(),
        };
        localStorage.setItem(IDENTITY_KEY, JSON.stringify(state.identity));
      }
    } catch {
      showToast("昵称可以在本局使用，但没能写入本机身份。");
    }
  }

  function rememberAvatar(avatar) {
    state.draftAvatars.create = avatar;
    state.draftAvatars.join = avatar;
    state.draftAvatars.rename = avatar;
    try {
      localStorage.setItem(AVATAR_KEY, avatar);
      if (state.identity) {
        state.identity = {
          ...state.identity,
          avatar,
          updatedAt: Date.now(),
        };
        localStorage.setItem(IDENTITY_KEY, JSON.stringify(state.identity));
      }
    } catch {
      showToast("头像没能保存到本地浏览器。");
    }
  }

  function finalizePendingProfileUpdate() {
    const pending = state.pendingProfileUpdate;
    const self = state.room?.self;
    if (!pending || !self || self.name !== pending.name) {
      return;
    }
    rememberName(pending.name);
    rememberAvatar(pending.avatar);
    state.pendingProfileUpdate = null;
  }

  function loadPreferences() {
    try {
      const saved = JSON.parse(localStorage.getItem(PREF_KEY) || "{}");
      state.preferences = Object.assign(state.preferences, saved);
      if (!Object.prototype.hasOwnProperty.call(saved, "performanceMode")) {
        const lite = PREFERS_STATIC_BY_DEFAULT || saved.motion === false;
        state.preferences.performanceMode = lite ? "lite" : "full";
        state.preferences.motion = !lite;
      }
    } catch {
      // Defaults are already loaded.
    }
    if (!state.preferences.effectsChosen && (IS_IOS || IS_HARMONY)) {
      state.preferences.performanceMode = "full";
      state.preferences.motion = true;
    }
    if (state.preferences.performanceMode !== "full") {
      state.preferences.performanceMode = "lite";
      state.preferences.motion = false;
    }
  }

  function savePreferences() {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify(state.preferences));
    } catch {
      // Preferences remain active for the current page.
    }
  }

  function loadOrientationPreference() {
    try {
      const saved = localStorage.getItem(ORIENTATION_KEY);
      if (["auto", "portrait", "landscape"].includes(saved)) {
        state.orientation = saved;
      }
    } catch {
      state.orientation = "auto";
    }
  }

  function saveOrientationPreference() {
    try {
      localStorage.setItem(ORIENTATION_KEY, state.orientation);
    } catch {
      // The preference remains active for the current page.
    }
  }

  function physicalOrientation() {
    return window.innerHeight >= window.innerWidth ? "portrait" : "landscape";
  }

  function hasPhoneLayout() {
    return (
      window.matchMedia("(pointer: coarse)").matches ||
      navigator.maxTouchPoints > 0 ||
      Math.min(window.innerWidth, window.innerHeight) <= 720
    );
  }

  function applyOrientationPreference() {
    const actual = physicalOrientation();
    const phoneLayout = hasPhoneLayout();
    const mismatch = phoneLayout && state.orientation !== "auto" && state.orientation !== actual;
    document.body.dataset.screenLayout = actual;
    document.body.dataset.orientationPreference = state.orientation;
    document.body.classList.toggle("orientation-prompt-open", mismatch);
    el.mobileOrientationButton.hidden = !phoneLayout;
    el.mobileOrientationButton.textContent =
      state.orientation === "portrait"
        ? "竖屏"
        : state.orientation === "landscape"
          ? "横屏"
          : "自动";
    el.mobileOrientationButton.title =
      state.orientation === "auto"
        ? "屏幕方向：自动跟随，点击切换"
        : `屏幕方向：${state.orientation === "portrait" ? "竖屏" : "横屏"}，点击切换`;
    el.orientationModeSelect.value = state.orientation;
    el.orientationModeSelect.closest(".orientation-tools-field").hidden = !phoneLayout;
    el.orientationPrompt.hidden = !mismatch;
    if (mismatch) {
      const landscape = state.orientation === "landscape";
      el.orientationPromptTitle.textContent = landscape ? "请把手机横过来" : "请把手机转为竖屏";
      el.orientationPromptText.textContent = landscape
        ? "旋转设备后，牌桌会自动切换到横屏布局。"
        : "旋转设备后，牌桌会自动恢复竖屏第一视角。";
    }
  }

  function scheduleOrientationUpdate() {
    if (state.orientationFrame) {
      return;
    }
    state.orientationFrame = window.requestAnimationFrame(() => {
      state.orientationFrame = null;
      applyOrientationPreference();
    });
  }

  async function tryLockOrientation() {
    if (state.orientation === "auto") {
      return;
    }
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
      if (screen.orientation?.lock) {
        await screen.orientation.lock(state.orientation === "portrait" ? "portrait" : "landscape");
      }
    } catch {
      // Browsers commonly reject orientation locks outside an installed app.
    } finally {
      applyOrientationPreference();
    }
  }

  function setOrientationPreference(mode, attemptLock = true) {
    if (!["auto", "portrait", "landscape"].includes(mode)) {
      return;
    }
    state.orientation = mode;
    saveOrientationPreference();
    applyOrientationPreference();
    if (attemptLock) {
      tryLockOrientation();
    }
  }

  function presetAvatar(avatar) {
    return PRESET_AVATARS.find((entry) => avatar === `preset:${entry.id}`) || PRESET_AVATARS[0];
  }

  function avatarMarkup(userOrAvatar, classes) {
    const avatar =
      typeof userOrAvatar === "string" ? userOrAvatar : userOrAvatar?.avatarUrl || "preset:jester";
    const extra = classes || "";
    if (avatar.startsWith("preset:")) {
      const preset = presetAvatar(avatar);
      return `<span class="avatar ${extra}" style="background:${preset.color}">${icon(preset.id)}</span>`;
    }
    return `<span class="avatar ${extra}"><img class="avatar-image" src="${escapeHtml(
      avatar
    )}" alt="" referrerpolicy="no-referrer" /></span>`;
  }

  function renderProfileAvatar(container, avatar) {
    if (!container) {
      return;
    }
    if (avatar.startsWith("preset:")) {
      const preset = presetAvatar(avatar);
      container.innerHTML = icon(preset.id);
      container.style.background = preset.color;
    } else {
      container.style.background = "";
      container.innerHTML = `<img class="avatar-image" src="${escapeHtml(
        avatar
      )}" alt="" referrerpolicy="no-referrer" />`;
    }
  }

  function renderAvatarPickers() {
    const pairs = [
      ["create", el.createPresetAvatars],
      ["join", el.joinPresetAvatars],
      ["rename", el.renamePresetAvatars],
    ];
    pairs.forEach(([mode, container]) => {
      if (!container) {
        return;
      }
      container.innerHTML = PRESET_AVATARS.map(
        (preset) =>
          `<button type="button" class="avatar-preset-button ${
            state.draftAvatars[mode] === `preset:${preset.id}` ? "is-selected" : ""
          }" data-avatar-mode="${mode}" data-preset="${
            preset.id
          }" aria-label="选择${preset.emoji}头像">${icon(preset.id)}</button>`
      ).join("");
    });
    renderProfileAvatar(el.createAvatarPreview, state.draftAvatars.create);
    renderProfileAvatar(el.joinAvatarPreview, state.draftAvatars.join);
    renderProfileAvatar(el.renameAvatarPreview, state.draftAvatars.rename);
  }

  async function compressAvatarFile(file) {
    if (!file) {
      return null;
    }
    if (file.size > 10 * 1024 * 1024) {
      throw new Error("原始图片不能超过 10MB。");
    }
    const signature = new Uint8Array(await file.slice(0, 32).arrayBuffer());
    const isPng =
      signature[0] === 0x89 &&
      signature[1] === 0x50 &&
      signature[2] === 0x4e &&
      signature[3] === 0x47;
    const isJpeg = signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff;
    const isWebp =
      String.fromCharCode(...signature.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...signature.slice(8, 12)) === "WEBP";
    const declaredType = String(file.type || "").toLowerCase();
    const extension = String(file.name || "")
      .toLowerCase()
      .split(".")
      .pop();
    const inferredType = isPng
      ? "image/png"
      : isJpeg
        ? "image/jpeg"
        : isWebp
          ? "image/webp"
          : ["image/png", "image/x-png", "image/apng"].includes(declaredType) ||
              ["png", "apng"].includes(extension)
            ? "image/png"
            : ["image/jpeg", "image/jpg"].includes(declaredType) ||
                ["jpg", "jpeg"].includes(extension)
              ? "image/jpeg"
              : declaredType === "image/webp" || extension === "webp"
                ? "image/webp"
                : "";
    if (!inferredType) {
      throw new Error("头像只支持 PNG、JPEG 或 WebP。");
    }
    let bitmap = null;
    if (typeof createImageBitmap === "function") {
      bitmap = await createImageBitmap(file, {
        imageOrientation: "from-image",
      }).catch(() => null);
    }
    if (!bitmap) {
      const objectUrl = URL.createObjectURL(
        file.type ? file : new Blob([file], { type: inferredType })
      );
      bitmap = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("无法读取这张图片。"));
        image.src = objectUrl;
      }).finally(() => URL.revokeObjectURL(objectUrl));
    }
    if (!bitmap) {
      throw new Error("无法读取这张图片。");
    }
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext("2d");
    const size = Math.min(bitmap.width, bitmap.height);
    const sx = (bitmap.width - size) / 2;
    const sy = (bitmap.height - size) / 2;
    context.drawImage(bitmap, sx, sy, size, size, 0, 0, 256, 256);
    bitmap.close?.();
    const encode = (targetCanvas, quality = 0.82) => {
      const dataUrl = targetCanvas.toDataURL("image/webp", quality);
      return dataUrl.startsWith("data:image/webp") ? dataUrl : targetCanvas.toDataURL("image/png");
    };
    let dataUrl = encode(canvas);
    if (dataUrl.length > 250_000) {
      const compact = document.createElement("canvas");
      compact.width = 192;
      compact.height = 192;
      const compactContext = compact.getContext("2d");
      compactContext.drawImage(canvas, 0, 0, 192, 192);
      dataUrl = encode(compact, 0.72);
    }
    if (dataUrl.length > 250_000) {
      throw new Error("图片压缩后仍然过大，请换一张更小的图片。");
    }
    return dataUrl;
  }

  async function applyAvatarFile(mode, file) {
    if (!file) {
      return;
    }
    try {
      const dataUrl = await compressAvatarFile(file);
      state.draftAvatars[mode] = dataUrl;
      renderAvatarPickers();
    } catch (error) {
      if (mode === "rename") {
        el.renameError.textContent = error.message;
        el.renameError.hidden = false;
      } else {
        setEntryError(error.message);
      }
    }
  }

  function setEntryError(message) {
    el.entryError.textContent = message || "";
    el.entryError.hidden = !message;
  }

  function showEntry(mode, errorMessage) {
    clearTimeout(state.reconnectTimer);
    state.entryMode = mode;
    el.loadingScreen.hidden = true;
    el.roomScreen.hidden = true;
    el.entryScreen.hidden = false;
    el.onlineTurnAlert.hidden = true;
    document.body.classList.remove("is-my-turn");
    if (document.title.startsWith("●")) {
      document.title = "三皮牌局 · 联机";
    }
    const preferredName = state.identity?.name || loadPreferredName();
    const preferredAvatar = state.identity?.avatar || loadPreferredAvatar();
    state.draftAvatars.create = preferredAvatar;
    state.draftAvatars.join = preferredAvatar;
    if (mode === "create" && !el.createName.value) {
      el.createName.value = preferredName;
    }
    if (mode === "join") {
      el.joinCode.textContent = state.roomCode || "------";
      if (!el.joinName.value) {
        el.joinName.value = preferredName;
      }
    }
    renderAvatarPickers();
    setEntryError(errorMessage || "");
    refreshIdentityUi();
  }

  function refreshHostEntryVisibility() {
    const privateHost = state.hostPortalMode && !state.hostAuthorized;
    const identityReady = !state.identity || state.identityUnlocked;
    el.hostPrivatePanel.hidden = !privateHost;
    el.identityGate.hidden = privateHost;
    el.createRoomPanel.hidden = state.entryMode !== "create" || privateHost || !identityReady;
    el.joinRoomPanel.hidden = state.entryMode !== "join" || !identityReady;
  }

  async function verifyHostToken() {
    if (!state.hostToken) {
      state.hostAuthorized = false;
      refreshHostEntryVisibility();
      return;
    }
    try {
      const response = await fetch("/api/host/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: state.hostToken }),
      });
      if (!response.ok) {
        state.hostToken = null;
        localStorage.removeItem(HOST_TOKEN_KEY);
        state.hostAuthorized = false;
      } else {
        state.hostAuthorized = true;
      }
    } catch {
      state.hostAuthorized = false;
    }
    refreshHostEntryVisibility();
  }

  function showRoom() {
    el.loadingScreen.hidden = true;
    el.entryScreen.hidden = true;
    el.roomScreen.hidden = false;
  }

  function setConnection(status, text) {
    el.connectionBadge.dataset.state = status;
    el.connectionBadge.innerHTML = `<i aria-hidden="true"></i>${escapeHtml(text)}`;
  }

  async function confirmEntryIdentity() {
    const pin = normalizeIdentityPin(el.identityPin.value);
    el.identityPin.value = pin;
    if (!identityPinIsValid(pin)) {
      setIdentityError("请输入完整的 6 位数字身份码。");
      el.identityPin.focus();
      return null;
    }
    if (state.identity) {
      if (!state.identityUnlocked && !(await verifyIdentityPin())) {
        return null;
      }
      return {
        pin,
        name: state.identity.name,
        avatar: state.identity.avatar,
        newIdentity: null,
      };
    }
    const name = el.createRoomPanel.hidden ? el.joinName.value.trim() : el.createName.value.trim();
    const avatar = el.createRoomPanel.hidden ? state.draftAvatars.join : state.draftAvatars.create;
    if (!name) {
      setIdentityError("请填写昵称。");
      (el.createRoomPanel.hidden ? el.joinName : el.createName).focus();
      return null;
    }
    try {
      return {
        pin,
        name,
        avatar,
        newIdentity: await createIdentity(pin, name, avatar),
      };
    } catch (error) {
      setIdentityError(error.message);
      return null;
    }
  }

  function persistNewIdentity(identity) {
    if (!identity) {
      return;
    }
    persistIdentity(identity);
    applyIdentityToDrafts(identity);
  }

  async function createRoom(event) {
    event.preventDefault();
    setEntryError("");
    setIdentityError("");
    const identity = await confirmEntryIdentity();
    if (!identity) {
      return;
    }
    const { name, avatar } = identity;
    const seatCap = Number(el.createSeatCap.value);
    el.createRoomButton.disabled = true;
    try {
      const payload = await requestJson("/api/rooms", {
        name,
        seatCap,
        avatar,
        ownerToken: state.hostPortalMode && state.hostAuthorized ? state.hostToken : undefined,
      });
      saveSession(payload.roomCode, payload);
      persistNewIdentity(identity.newIdentity);
      rememberName(name);
      rememberAvatar(avatar);
      state.roomCode = payload.roomCode;
      history.replaceState({}, "", `/room/${payload.roomCode}`);
      showRoom();
      connectSocket();
    } catch (error) {
      setEntryError(error.message);
    } finally {
      el.createRoomButton.disabled = false;
    }
  }

  async function joinRoom(event) {
    event.preventDefault();
    if (!state.roomCode) {
      setEntryError("房间链接无效。");
      return;
    }
    setEntryError("");
    setIdentityError("");
    const identity = await confirmEntryIdentity();
    if (!identity) {
      return;
    }
    const { name, avatar } = identity;
    el.joinRoomButton.disabled = true;
    try {
      const payload = await requestJson(`/api/rooms/${state.roomCode}/join`, { name, avatar });
      saveSession(state.roomCode, payload);
      persistNewIdentity(identity.newIdentity);
      rememberName(name);
      rememberAvatar(avatar);
      showRoom();
      connectSocket();
    } catch (error) {
      setEntryError(error.message);
    } finally {
      el.joinRoomButton.disabled = false;
    }
  }

  async function restoreSession() {
    const saved = loadSession(state.roomCode);
    if (!saved) {
      showEntry("join");
      return;
    }
    state.token = saved.token;
    state.userId = saved.userId;
    try {
      const payload = await requestJson(`/api/rooms/${state.roomCode}/join`, {
        token: saved.token,
      });
      saveSession(state.roomCode, payload);
      showRoom();
      connectSocket();
    } catch (error) {
      if (error.status === 401 || error.status === 403 || error.status === 404) {
        removeSession(state.roomCode);
        showEntry("join", error.message);
        return;
      }
      showEntry("join", `暂时无法连接服务器：${error.message}`);
    }
  }

  async function restoreFragmentSession(token) {
    state.token = token;
    try {
      const payload = await requestJson(`/api/rooms/${state.roomCode}/join`, { token });
      saveSession(state.roomCode, payload);
      showRoom();
      connectSocket();
    } catch (error) {
      removeSession(state.roomCode);
      showEntry("join", `房主链接已失效：${error.message}`);
    }
  }

  function connectSocket() {
    if (!state.token || !state.roomCode) {
      return;
    }
    clearTimeout(state.reconnectTimer);
    state.intentionalClose = false;
    setConnection("reconnecting", "连接中");
    const protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(`${protocol}//${location.host}/ws`);
    state.socket = socket;

    socket.addEventListener("open", () => {
      state.reconnectAttempt = 0;
      socket.send(
        JSON.stringify({
          type: "auth",
          roomCode: state.roomCode,
          token: state.token,
        })
      );
    });

    socket.addEventListener("message", (event) => {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        showToast("收到无法识别的服务器消息。");
        return;
      }
      if (message.type === "room:state") {
        const previousRoom = state.room;
        state.room = message.room;
        state.pendingAction = false;
        finalizePendingProfileUpdate();
        setConnection("connected", "已连接");
        showRoom();
        scheduleRender();
        playDecisionEffects(previousRoom, state.room);
        if (previousRoom?.code === state.room.code && previousRoom.game?.handNo === state.room.game?.handNo && previousRoom.game?.phase !== "complete") playResultSoundForGame(state.room.game);
        if (!state.pageHidden) {
          flushChatBubble();
        }
      } else if (message.type === "room:chat") {
        handleIncomingChat(message.message);
      } else if (message.type === "table:fx") {
        actionBurst(message);
      } else if (message.type === "room:emote") {
        handleIncomingChat(message.message);
        animateIncomingEmote(message.message);
      } else if (message.type === "room:chat-history") {
        if (state.room?.chat) {
          state.room.chat.messages = message.messages;
          if (state.activeSocialTab === "chat") {
            renderChat(true);
          }
        }
      } else if (message.type === "error") {
        state.pendingAction = false;
        state.pendingProfileUpdate = null;
        showToast(message.message || "操作失败");
        if (el.renameDialog.open) {
          el.renameError.textContent = message.message || "昵称修改失败";
          el.renameError.hidden = false;
        }
        renderActionControls();
      }
    });

    socket.addEventListener("close", (event) => {
      if (state.intentionalClose) {
        return;
      }
      if (event.code === 4001) {
        state.intentionalClose = true;
        setConnection("reconnecting", "已被新页面接管");
        showToast("该房间已在另一个页面打开，本页面停止同步");
        return;
      }
      if (event.code === 4004) {
        state.intentionalClose = true;
        removeSession(state.roomCode);
        showEntry("join", "房间不存在、凭证已失效，或服务器已经重启。");
        return;
      }
      setConnection("reconnecting", "重连中");
      state.reconnectAttempt += 1;
      const delay = Math.min(8000, 700 * 2 ** Math.min(4, state.reconnectAttempt));
      state.reconnectTimer = setTimeout(connectSocket, delay);
      if ([4003, 4008].includes(event.code)) {
        showToast("连接认证失败，请刷新页面后重试");
      }
    });
    socket.addEventListener("error", () => {
      setConnection("reconnecting", "连接异常");
    });
  }

  function sendMessage(message) {
    if (!state.socket || state.socket.readyState !== WebSocket.OPEN) {
      showToast("连接正在恢复，请稍后再试。");
      return false;
    }
    state.socket.send(JSON.stringify(message));
    return true;
  }

  function ensureAudioContext() {
    if (state.pageHidden || !state.preferences.sound) {
      return null;
    }
    if (!state.audioContext) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) {
        return null;
      }
      state.audioContext = new AudioContext();
    }
    if (state.audioContext.state === "suspended") {
      state.audioContext.resume().catch(() => {});
    }
    return state.audioContext;
  }

  // Midnight table: audio buses, limited speech queue and cached one-shot samples.
  const byId = (id) => document.getElementById(id);
  const props = {
    egg: "鸡蛋",
    tomato: "番茄",
    flower: "鲜花",
    slipper: "拖鞋",
    poop: "便便",
    brick: "板砖",
    cucumber: "黄瓜",
    melon: "西瓜",
    tea: "茶水",
    beer: "啤酒",
    champagne: "香槟",
    money: "钞票",
    clap: "鼓掌",
    clown: "小丑",
    crown: "皇冠",
    fish: "咸鱼",
  };
  const icon = (id) =>
    '<svg class="club-icon" aria-hidden="true" viewBox="0 0 64 64"><use href="/assets/club.svg#' +
    id +
    '"/></svg>';
  const userName = (id) => state.room?.users.find((u) => u.id === id)?.name || "玩家";
  const themes = ["午夜牌厅", "真实牌桌", "黑金奢华", "川渝茶馆", "搞怪朋友局", "极简清脆"];
  const channels = { game: "游戏音效", prop: "道具音效", talk: "聊天语音", room: "环境音" };
  const mix = { theme: 0, voice: "m", game: 65, prop: 55, talk: 85, room: 0, favorites: [] };
  const buses = {},
    clips = new Map();
  let ambience,
    speech,
    speechSerial = 0;
  function setupMix() {
    Object.assign(mix, state.preferences.club);
    byId("clubVoice").value = mix.voice;
    byId("mixControls").innerHTML =
      '<label>提示音<select id="clubTheme">' +
      themes.map((t, i) => '<option value="' + i + '">' + t + "</option>").join("") +
      '</select></label><button id="previewCue">试听提示音</button>' +
      Object.entries(channels)
        .map(
          ([id, label]) =>
            "<label>" +
            label +
            '<input type="range" min="0" max="100" data-bus="' +
            id +
            '" value="' +
            mix[id] +
            '"></label>'
        )
        .join("");
    byId("clubTheme").value = mix.theme;
    byId("clubTheme").onchange = (e) => {
      mix.theme = +e.target.value;
      saveMix();
      cue("turn");
    };
    byId("previewCue").onclick = () => cue("turn");
    byId("mixOpen").onclick = () => byId("mixer").showModal();
    byId("clubVoice").onchange = (e) => {
      mix.voice = e.target.value;
      saveMix();
    };
    byId("mixControls").oninput = (e) => {
      if (e.target.dataset.bus) {
        mix[e.target.dataset.bus] = +e.target.value;
        saveMix();
      }
    };
    document.addEventListener(
      "pointerdown",
      () => {
        if (ensureAudioContext()) syncMix();
      },
      { passive: true }
    );
  }
  function saveMix() {
    state.preferences.club = mix;
    savePreferences();
    syncMix();
  }
  function syncMix() {
    const c = state.audioContext,
      on = !state.pageHidden && state.preferences.sound;
    if (!on || state.preferences.localChatMuted || !mix.talk) stopVoice();
    if (!c) return;
    for (const id of Object.keys(channels)) {
      if (!buses[id]) {
        buses[id] = c.createGain();
        buses[id].connect(c.destination);
      }
      const muted = !on || (state.preferences.localChatMuted && ["talk", "prop"].includes(id));
      buses[id].gain.setTargetAtTime(muted ? 0 : mix[id] / 100, c.currentTime, 0.012);
    }
    if (mix.room && on && state.room?.game && !ambience) {
      const buf = c.createBuffer(1, c.sampleRate * 4, c.sampleRate),
        data = buf.getChannelData(0);
      let v = 0;
      for (let i = 0; i < data.length; i++) {
        v = 0.974 * v + 0.003 * (Math.random() - 0.5);
        data[i] = v;
      }
      ambience = c.createBufferSource();
      ambience.buffer = buf;
      ambience.loop = true;
      ambience.connect(buses.room);
      ambience.start();
    } else if (ambience && (!on || !mix.room || !state.room?.game)) {
      ambience.stop();
      ambience = null;
    }
  }
  function soundContext(bus) {
    if (!mix[bus] || (state.preferences.localChatMuted && ["prop", "talk"].includes(bus))) return;
    const c = ensureAudioContext();
    if (!c) return;
    if (!buses[bus]) syncMix();
    return c;
  }
  function route(c, node, bus, pan) {
    if (c.createStereoPanner && pan) {
      const p = c.createStereoPanner();
      p.pan.value = Math.min(0.75, Math.max(-0.75, pan));
      node.connect(p);
      p.connect(buses[bus]);
    } else node.connect(buses[bus]);
  }
  function clip(c, path) {
    if (!clips.has(path)) {
      if (clips.size > 38) clips.delete(clips.keys().next().value);
      clips.set(
        path,
        fetch(path)
          .then((r) => {
            if (!r.ok) throw Error();
            return r.arrayBuffer();
          })
          .then((b) => c.decodeAudioData(b))
          .catch(() => {
            clips.delete(path);
            return null;
          })
      );
    }
    return clips.get(path);
  }
  async function sample(name, volume = 0.65, pan = 0, bus = "game", rate = 1) {
    const c = soundContext(bus);
    if (!c) return;
    const b = await clip(c, "/assets/" + name + ".mp3");
    if (!b || state.pageHidden) return;
    const n = c.createBufferSource(),
      g = c.createGain();
    n.buffer = b;
    n.playbackRate.value = rate * (0.97 + Math.random() * 0.06);
    g.gain.value = volume;
    n.connect(g);
    route(c, g, bus, pan);
    n.start();
  }
  function stopVoice() {
    speechSerial++;
    state.voiceQueue.length = 0;
    if (speech) {
      speech.onended = null;
      speech.stop();
      speech = null;
    }
    state.voicePlaying = false;
  }
  function say(id, voice = "m", preview = false) {
    if (preview) stopVoice();
    if (!soundContext("talk")) return;
    if (state.voiceQueue.length >= 2) state.voiceQueue.shift();
    state.voiceQueue.push({ id, voice });
    if (!state.voicePlaying) nextVoice();
  }
  async function nextVoice() {
    const entry = state.voiceQueue.shift(),
      c = soundContext("talk");
    if (!entry || !c) {
      state.voicePlaying = false;
      speech = null;
      return;
    }
    const serial = ++speechSerial;
    state.voicePlaying = true;
    const b = await clip(
      c,
      "/assets/voice/" +
        (entry.voice === "f" ? "f" : "m") +
        "-" +
        encodeURIComponent(entry.id) +
        ".mp3?v=publiccast1"
    );
    if (serial !== speechSerial) return;
    if (!b) {
      nextVoice();
      return;
    }
    speech = c.createBufferSource();
    speech.buffer = b;
    speech.connect(buses.talk);
    speech.onended = nextVoice;
    speech.start();
  }
  // Short decaying partials and filtered impacts add body to each material.
  function hit(freq, duration, gain, delay = 0, pan = 0, bus = "game", noise = false, end = freq) {
    const c = soundContext(bus);
    if (!c) return;
    let n, out;
    const t = c.currentTime + delay,
      g = c.createGain();
    if (noise) {
      const b = c.createBuffer(1, Math.ceil(duration * c.sampleRate), c.sampleRate),
        data = b.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      n = c.createBufferSource();
      n.buffer = b;
      out = c.createBiquadFilter();
      out.type = "bandpass";
      out.frequency.value = freq;
      n.connect(out);
    } else {
      n = out = c.createOscillator();
      n.frequency.setValueAtTime(freq, t);
      n.frequency.exponentialRampToValueAtTime(end, t + duration);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    out.connect(g);
    route(c, g, bus, pan);
    n.start(t);
    n.stop(t + duration);
  }
  function cue(type) {
    if (mix.theme === 1) {
      sample(type === "win" ? "collect" : "chips");
      return;
    }
    if (mix.theme === 3) {
      sample("flip", 0.55);
      sample(type, 0.68);
      return;
    }
    const notes = [[293, 440, 587], [], [392, 587, 784, 1175], [], [220, 392, 660], [880]][
      mix.theme
    ];
    notes.forEach((f, i) => {
      f *= type === "loss" ? 0.5 : type === "win" ? 1.34 : 1;
      hit(f, 0.48, 0.074, i * 0.078, 0, "game", false, mix.theme === 4 ? f * 1.45 : f);
      hit(f * 2.01, 0.15, 0.022, i * 0.078);
    });
  }
  function playDealSound() {
    sample("deal", 0.55);
  }
  function playShuffleCeremonySound() {
    sample("shuffle");
  }
  function playChatTone() {
    hit(660, 0.11, 0.035, 0, 0, "talk", false, 910);
  }
  function impact(id, pan) {
    const [body, air, decay, count] = {
      egg: [230, 4900, 0.11, 4],
      tomato: [115, 850, 0.25, 6],
      flower: [920, 5200, 0.45, 3],
      slipper: [140, 2600, 0.15, 2],
      poop: [90, 580, 0.33, 3],
      brick: [66, 490, 0.36, 2],
      cucumber: [305, 3400, 0.13, 3],
      melon: [125, 1200, 0.17, 8],
      tea: [480, 1950, 0.28, 7],
      beer: [1280, 3600, 0.47, 2],
      champagne: [380, 5400, 0.37, 6],
      money: [630, 4400, 0.1, 6],
      clap: [350, 2100, 0.19, 4],
      clown: [335, 710, 0.23, 2],
      crown: [1046, 2900, 0.58, 3],
      fish: [136, 1800, 0.18, 3],
    }[id];
    const bright = ["beer", "flower", "crown"].includes(id);
    for (let i = 0; i < count; i++) {
      const t = i * (id === "clap" ? 0.14 : bright ? 0.085 : 0.036),
        f = body * (bright ? [1, 1.25, 1.5][i] : 1 + Math.random() * 0.23);
      hit(air, decay, 0.42 / (1 + i * 0.3), t, pan, "prop", true);
      hit(
        f,
        decay,
        (id === "money" ? 0.013 : 0.11) / (1 + i * 0.2),
        t,
        pan,
        "prop",
        false,
        bright ? f : f * 0.43
      );
    }
  }

  let category = "推荐",
    replyId = "",
    replyTimer,
    clubKey = "";
  function paintClub() {
    const chat = state.room?.chat;
    if (!chat) return;
    const game = state.room.game;
    const key = [
      state.room.code,
      category,
      chat.enabled,
      chat.muted,
      game?.phase,
      state.room.status,
      mix.favorites.join(),
      game?.summary?.winners?.join(),
    ].join("|");
    if (key === clubKey) return;
    clubKey = key;
    const cats = [
      "推荐",
      "道具",
      "收藏",
      "常用",
      "催促",
      "挑衅",
      "嘲讽",
      "诈唬",
      "破防",
      "庆祝",
      "回敬",
      "复活",
    ];
    byId("clubTabs").innerHTML = cats
      .map(
        (c) =>
          '<button type="button" data-cat="' +
          c +
          '" aria-pressed="' +
          (category === c) +
          '">' +
          c +
          "</button>"
      )
      .join("");
    const off = chat.enabled && !chat.muted ? "" : " disabled";
    if (category === "道具") {
      el.quickPhraseBar.innerHTML =
        '<div class="prop-grid">' +
        chat.emoteItems
          .filter((k) => Object.hasOwn(props, k))
          .map(
            (k) =>
              '<button type="button" class="emote-button" data-emote="' +
              k +
              '"' +
              off +
              ">" +
              icon(k) +
              props[k] +
              "</button>"
          )
          .join("") +
        "</div>";
      return;
    }
    const suggest = state.room.self?.rewindEligible
      ? "复活"
      : game?.phase === "complete"
        ? game.summary?.winners?.includes(findSelfGameIndex(game))
          ? "庆祝"
          : "破防"
        : game?.phase === "bet2"
          ? "诈唬"
          : "挑衅";
    el.quickPhraseBar.innerHTML =
      chat.quickPhrases
        .filter((p) =>
          category === "收藏"
            ? mix.favorites.includes(p.id)
            : (p.category || "常用") === (category === "推荐" ? suggest : category)
        )
        .map(
          (p) =>
            '<div class="phrase-line"><button data-phrase-id="' +
            p.id +
            '"' +
            off +
            ">" +
            escapeHtml(p.text) +
            '</button><button title="试听" aria-label="试听" data-hear="' +
            p.id +
            '">▷</button><button title="收藏" aria-label="收藏" data-fav="' +
            p.id +
            '">' +
            (mix.favorites.includes(p.id) ? "★" : "☆") +
            "</button></div>"
        )
        .join("") || "<p>点语音旁的 ☆ 收藏常用句。</p>";
    el.quickPhraseBar.scrollTop = 0;
  }
  function offerReply(m) {
    const b = byId("retort");
    if (
      state.preferences.localChatMuted ||
      !state.room.chat.enabled ||
      state.room.chat.muted ||
      state.pageHidden
    )
      return;
    clearTimeout(replyTimer);
    b.hidden = false;
    b.textContent = "回敬 " + userName(m.userId) + " ↗";
    b.onclick = () => {
      direct(m.userId, "回敬", m.id);
      b.hidden = true;
    };
    replyTimer = setTimeout(() => (b.hidden = true), 5200);
  }
  function direct(id, tab, reply = "") {
    if (!state.room?.users.some((u) => u.id === id) || id === state.room.self.id) return;
    category = tab;
    replyId = reply;
    setOpponentDrawerOpen(false);
    setSocialTab("chat");
    if (el.mobileToolsButton.getBoundingClientRect().width) setMobileToolsOpen(true);
    el.emoteTarget.value = id;
    requestAnimationFrame(() => byId("club").scrollIntoView({ block: "nearest" }));
  }
  function direction() {
    return { targetId: el.emoteTarget.value, replyTo: replyId };
  }
  function bindClub() {
    byId("clubTabs").onclick = (e) => {
      if (e.target.dataset.cat) {
        category = e.target.dataset.cat;
        paintClub();
      }
    };
    el.emoteTarget.onchange = () => (replyId = "");
    el.quickPhraseBar.onclick = (e) => {
      const b = e.target.closest("button");
      if (!b || b.disabled) return;
      const { fav, hear, emote, phraseId } = b.dataset;
      if (fav) {
        mix.favorites = mix.favorites.includes(fav)
          ? mix.favorites.filter((i) => i !== fav)
          : mix.favorites.concat(fav);
        const pos = el.quickPhraseBar.scrollTop;
        saveMix();
        paintClub();
        el.quickPhraseBar.scrollTop = pos;
        return;
      }
      if (hear) {
        say(hear, mix.voice, true);
        return;
      }
      if (emote && !el.emoteTarget.value) {
        showToast("先选择互动对象，或点对方头像");
        return;
      }
      if (
        sendMessage(
          emote
            ? { type: "emote:throw", item: emote, ...direction() }
            : { type: "chat:send", kind: "quick", voice: mix.voice, phraseId, ...direction() }
        )
      ) {
        replyId = "";
        setMobileToolsOpen(false);
      }
    };
    byId("clubSeats").onclick = (e) => {
      const b = e.target.closest("[data-opponent]");
      if (b) direct(state.room.game.players[+b.dataset.opponent].id, "道具");
    };
    el.onlineSeatLayer.addEventListener("click", (e) => {
      const seat = e.target.closest(".seat");
      if (seat && e.target.closest(".avatar"))
        direct(state.room.game.players[+seat.dataset.seatIndex].id, "道具");
    });
  }
  function seatFor(i) {
    if (i < 0) return null;
    const s =
      i === findSelfGameIndex(state.room.game)
        ? document.querySelector(".human-hand-card")
        : document.querySelector('.seat[data-seat-index="' + i + '"]');
    const r = s?.getBoundingClientRect();
    if (r?.width && r.bottom > 0 && r.top < innerHeight && r.left < innerWidth && r.right > 0)
      return s;
    const compact = byId("clubSeats").querySelector('[data-opponent="' + i + '"]');
    if (compact?.offsetWidth) return compact;
    return el.mobileOpponentsToggle.offsetWidth ? el.mobileOpponentsToggle : null;
  }
  function point(node) {
    const r = (
      node?.querySelector(".avatar") ||
      node ||
      el.onlinePotAmount
    ).getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  }
  function fx(html, x, y, cls = "") {
    const n = document.createElement("span");
    n.className = "club-fx " + cls;
    n.innerHTML = html;
    n.style.left = x + "px";
    n.style.top = y + "px";
    document.body.appendChild(n);
    return n;
  }
  function runFx(n, frames, duration, easing = "ease-out") {
    if (!prefsMotion() || !n.animate) {
      setTimeout(() => n.remove(), 500);
      return;
    }
    const a = n.animate(frames, { duration, easing });
    a.finished.then(
      () => n.remove(),
      () => n.remove()
    );
  }
  // Render public announcements separately from the legacy card and chip effects.
  function story(title, detail, origin, { color = "#ffd98f", large = false, pointAt } = {}) {
    if (state.pageHidden) return;
    if (large) document.querySelectorAll(".story-fx, .v13flare").forEach(node => node.remove());
    const [x, y] = pointAt || point(origin || el.onlinePotAmount);
    const label = fx("", x, y, "story-fx" + (large ? " story-major" : ""));
    label.setAttribute("role", "status");
    label.style.setProperty("--story-color", color);
    label.style.left = Math.max(130, Math.min(innerWidth - 130, x)) + "px";
    label.style.top = Math.max(90, Math.min(innerHeight - 80, y)) + "px";
    const heading = document.createElement("strong");
    heading.textContent = title;
    const caption = document.createElement("span");
    caption.textContent = detail;
    label.append(heading, caption);
    if (prefsMotion()) {
      runFx(label, [
        { opacity: 0, scale: ".78" },
        { opacity: 1, scale: "1.06", offset: .17 },
        { opacity: 1, scale: "1", offset: .82 },
        { opacity: 0, scale: ".98" }
      ], large ? 1850 : 1300);
      if (large) {
        for (const duration of [630, 1080]) {
          const wave = fx("", x, y, "shock-ring");
          wave.style.color = color;
          runFx(wave, [{ transform: "scale(.3)" }, { transform: "scale(3.8)", opacity: 0 }], duration);
        }
        el.onlineTableShell.animate([{ boxShadow: "inset 0 0 62px " + color }, { boxShadow: "none" }], 700);
        hit(124, .48, .12, 0, 0, "game", false, 48);
      }
    } else {
      origin?.classList.add("story-highlight");
      setTimeout(() => { label.remove(); origin?.classList.remove("story-highlight"); }, 1750);
    }
  }

  function playDecisionEffects(previous, next) {
    const before = previous?.game, game = next.game;
    if (previous?.code !== next.code || !before || !game || before.handNo !== game.handNo) return;
    if (game.presentation || game.phase === "complete") return;
    const secondOpenerReady = game.phase === "bet2" && !game.look && before.phase !== "bet2";
    requestAnimationFrame(() => {
      if (state.room?.game?.handNo !== game.handNo || state.room?.code !== next.code) return;
      for (const p of game.players) {
        const old = before.players.find(entry => entry.id === p.id);
        if (!old || !old.blind || p.blind || p.folded) continue;
        const seat = seatFor(p.seat);
        const mine = p.id === next.self.id;
        story("看底牌", mine ? "你已查看底牌" : p.name + " · 闷牌 → 已看", seat, { color: "#8ee7ff" });
        if (mine && prefsMotion()) {
          const card = seat?.querySelector(".role-hole .playing-card");
          card?.animate([
            { clipPath: "inset(0 79% 77% 0 round 5px)", transform: "rotate(-8deg) scale(.92)" },
            { clipPath: "inset(0 round 5px)", transform: "none" }
          ], { duration: 460, easing: "cubic-bezier(.2,.8,.2,1)" });
          sample("flip", .58);
        }
      }
      if (secondOpenerReady && Number.isInteger(game.secondOpenerIndex) && game.secondOpenerIndex !== game.openerIndex) {
        const nextSeat = seatFor(game.secondOpenerIndex);
        const opener = game.players[game.secondOpenerIndex];
        const actor = game.players[game.actorIndex];
        story("末轮先手", opener.name + (actor && opener.id !== actor.id ? " · 当前行动 " + actor.name : ""), nextSeat);
        if (prefsMotion()) {
          const [x, y] = point(seatFor(game.openerIndex));
          const [nx, ny] = point(nextSeat);
          const marker = fx("先", x, y, "story-marker");
          runFx(marker, [
            { transform: "translate(0,0) scale(.8)" },
            { transform: "translate(" + (nx-x) + "px," + (ny-y) + "px) scale(1.16)", offset:.78 },
            { transform: "translate(" + (nx-x) + "px," + (ny-y) + "px) scale(1.4)", opacity:0 }
          ], 650);
        }
        sample("chips", .42);
      }
    });
  }

  function settlementStory(game, room) {
    const summary = game.summary;
    if (!summary?.winners?.length) return null;
    const winner = game.players[summary.winners[0]];
    const solo = summary.winners.length === 1;
    const [top, runner] = summary.evaluations;
    const narrow = solo && top?.evaluation.kind === "sum" && runner?.evaluation.kind === "sum" &&
      top.evaluation.score - runner.evaluation.score === 1;
    const returned = summary.winners.map(i => game.players[i]).filter(p =>
      room.users.some(u => u.id === p.id && u.revivalHandNo === game.handNo));
    const notices = [];
    if (solo && winner.blind) notices.push(summary.showdown ? "暗打通吃" : "暗打收池");
    if (narrow) notices.push("仅胜 1 点");
    if (returned.length) notices.push("回桌首胜");
    if (!notices.length) return null;
    const amounts = summary.awards.filter(a => summary.winners.includes(a.playerIndex))
      .map(a => a.name + " +" + formatNumber(a.amount)).join("、");
    const score = narrow ? " · " + top.evaluation.score + " 比 " + runner.evaluation.score : "";
    const extra = notices.slice(1).join(" · ");
    const comeback = returned.length && (!solo || winner.id !== returned[0].id)
      ? " · 回桌首胜 " + returned.map(p => p.name).join("、") : "";
    return { title: notices[0], detail: amounts + score + (extra ? " · " + extra : "") + comeback, winner };
  }

  const airTosses = new Map();
  const seenTosses = new Set();
  let tossRoom = "";
  function trackToss(flight) {
    if (!flight.id) return;
    airTosses.set(flight.id, flight);
    const previous = airTosses.get(flight.replyTo);
    if (!previous || previous.player !== flight.target || previous.target !== flight.player ||
      previous.end <= flight.start || previous.pending) return;
    for (let time = flight.start; time < Math.min(flight.end, previous.end); time += 8) {
      const [x, y] = flight.at(time), [px, py] = previous.at(time);
      if (Math.hypot(x - px, y - py) > 29) continue;
      previous.pending = flight.pending = true;
      setTimeout(() => {
        if (state.room?.code !== flight.room || state.room?.game?.handNo !== flight.hand ||
           state.pageHidden || !prefsMotion() ||
           airTosses.get(previous.id) !== previous || airTosses.get(flight.id) !== flight) return;
        for (const toss of [previous, flight]) {
          toss.hit = true;
          toss.node.remove();
          airTosses.delete(toss.id);
        }
        const at = [(x + px) / 2, (y + py) / 2];
        story("空中碰撞", userName(previous.player) + " 的" + props[previous.item] +
          " 撞上 " + userName(flight.player) + " 的" + props[flight.item], null, { pointAt: at });
        const ring = fx("", at[0], at[1], "shock-ring");
        runFx(ring, [{ transform: "scale(.15)" }, { transform: "scale(2)", opacity: 0 }], 520);
        impact(flight.item, (at[0] / innerWidth) * 2 - 1);
      }, Math.max(0, time - performance.now()));
      break;
    }
  }

  function animateIncomingEmote(m) {
    const game = state.room?.game,
      id = m.item;
    if (!game || state.pageHidden || !Object.hasOwn(props, id)) return;
    if (tossRoom !== state.room.code) {
      tossRoom = state.room.code;
      seenTosses.clear();
      airTosses.clear();
    }
    if (m.id && seenTosses.has(m.id)) return;
    if (m.id) seenTosses.add(m.id);
    if (seenTosses.size > 150) seenTosses.delete(seenTosses.values().next().value);
    const seat = (user) => seatFor(game.players.findIndex((p) => p.id === user));
    const [x, y] = point(seat(m.userId)),
      [u, v] = point(seat(m.targetId));
    const dx = u - x,
      dy = v - y,
      d = Math.hypot(dx, dy),
      pan = (u / innerWidth) * 2 - 1;
    const ms = prefsMotion() ? Math.min(750, 330 + d * 0.43) : 0;
    const gentle = ["crown", "flower", "tea", "clap", "beer", "champagne", "money"].includes(id);
    const spin = gentle ? 8 : id === "brick" ? 75 : id === "fish" ? -215 : 360;
    let flight;
    if (ms) {
      hit(1400, 0.25, 0.09, 0, pan, "prop", true);
      const n = fx(icon(id), x, y, "toss");
      const arc = Math.max(0, Math.min(155, d * 0.32, y * 0.7, v * 0.7));
      const start = performance.now();
      flight = {
        id: m.id, replyTo: m.replyTo, player: m.userId, target: m.targetId, item: id,
        room: state.room.code, hand: game.handNo, node: n, start, end: start + ms,
        at(time) {
          const t = (time - start) / ms;
          return [x + dx * t, y + dy * t - 4 * t * (1-t) * arc];
        }
      };
      trackToss(flight);
      runFx(
        n,
        Array.from({ length: 13 }, (_, i) => {
          const t = i / 12;
          return {
            transform:
              "translate(" +
              dx * t +
              "px," +
              (dy * t - 4 * t * (1 - t) * arc) +
              "px) rotate(" +
              spin * t +
              "deg) scale(" +
              (1 + 0.38 * Math.sin(t * Math.PI)) +
              ")",
          };
        }),
        ms,
        "linear"
      );
    }
    setTimeout(() => {
      if (flight && airTosses.get(flight.id) === flight) airTosses.delete(flight.id);
      if (flight?.hit || state.pageHidden || state.room?.game?.handNo !== game.handNo ||
        (flight && state.room.code !== flight.room)) return;
      impact(id, pan);
      const [a, b] = point(seat(m.targetId));
      const sticker = ["crown", "clown", "flower", "clap", "beer"].includes(id);
      const tone =
        {
          tomato: "#ff4237",
          egg: "#ffbf30",
          tea: "#d38a42",
          melon: "#ff6668",
          poop: "#946031",
          flower: "#ed7390",
          fish: "#65cdff",
          money: "#95daac",
          cucumber: "#ade889",
          beer: "#fff7c7",
          brick: "#dc7d57",
        }[id] || "#ffdc8d";
      const mark = fx(icon(id), a, id === "crown" ? Math.max(30, b - 22) : b, "toss");
      runFx(
        mark,
        [
          { transform: "scale(1.4)" },
          { transform: "scale(.9)", offset: 0.16 },
          { transform: sticker ? "scale(1)" : "translateY(23px) rotate(-24deg)", opacity: 0 },
        ],
        sticker ? 2100 : 650
      );
      if (!ms || !prefsMotion()) return;
      if (["egg", "tomato", "tea", "melon"].includes(id)) {
        const splash = fx("", a, b, "stain");
        splash.style.background = tone;
        runFx(
          splash,
          [
            { transform: "scale(.25)" },
            { transform: "scale(1)", offset: 0.12 },
            { transform: "translateY(18px) scaleY(1.3)", opacity: 0 },
          ],
          1220
        );
      }
      const avatar = seat(m.targetId)?.querySelector(".avatar");
      if (!gentle)
        avatar?.animate(
          [{ transform: "rotate(-12deg)" }, { transform: "rotate(9deg)" }, { transform: "none" }],
          240
        );
      for (let i = 0; i < 10; i++) {
        const angle = i * 0.628,
          r = 26 + Math.random() * 42,
          dx = Math.cos(angle) * r,
          dy = Math.sin(angle) * r;
        const bit = fx(id === "money" ? icon(id) : "", a, b, "droplet");
        bit.style.background = id === "money" ? "transparent" : tone;
        if (["egg", "tea", "tomato"].includes(id)) bit.style.height = "14px";
        if (id === "egg" && i % 2 === 0) {
          bit.classList.add("shell");
          bit.style.background = "#ffeac4";
        }
        if (id === "melon" && i % 2 === 0) {
          bit.style.background = "#301924";
          bit.style.width = "4px";
        }
        if (id === "flower") bit.style.borderRadius = "100% 0 100% 0";
        if (id === "crown" || id === "champagne")
          bit.style.clipPath =
            "polygon(50% 0,60% 40%,100% 50%,60% 60%,50% 100%,40% 60%,0 50%,40% 40%)";
        if (id === "brick" || id === "money") bit.style.borderRadius = "1px";
        const rise = ["champagne", "beer", "poop"].includes(id);
        runFx(
          bit,
          [
            { transform: "scale(.3)" },
            { transform: "translate(" + dx + "px," + dy + "px)", offset: 0.42 },
            {
              transform:
                "translate(" + dx * 1.2 + "px," + (dy + (rise ? -65 : 52)) + "px) rotate(100deg)",
              opacity: 0,
            },
          ],
          480 + i * 55
        );
      }
    }, ms);
  }
  let chipHistory;
  function transfer(start, end, count) {
    if (!prefsMotion() || state.pageHidden) return;
    const [x, y] = point(start),
      [u, v] = point(end);
    for (let j = 0; j < count; j++) {
      const n = fx('<i class="jeton"></i>', x + j * 3, y - j * 3, "chip-fx");
      runFx(
        n,
        [
          { transform: "translate(0,0)" },
          {
            transform: "translate(" + (u - x) + "px," + (v - y) + "px) rotate(20deg)",
            opacity: 0.45,
          },
        ],
        355 + j * 60,
        "cubic-bezier(.3,0,.18,1)"
      );
    }
  }
  function foldHand() {
    sample("fold");
    if (prefsMotion())
      document
        .querySelectorAll(".human-hand-card .playing-card")
        .forEach((n) =>
          n.animate(
            [{ opacity: 1 }, { transform: "translateY(-42px) scale(.72)", opacity: 0.1 }],
            320
          )
        );
  }
  let pulseKey = "",
    lastPhase = "",
    raises = 0,
    previousAlive = 0,
    showdownPlayed = false;
  const litCards = new Set(),
    levels = new Map();
  let effectUntil = 0,
    priority = 0;
  function flare(text, color, weight = 1, origin = el.onlinePotAmount) {
    if (
      !prefsMotion() ||
      state.pageHidden ||
      !origin ||
      (performance.now() < effectUntil && weight < priority)
    )
      return;
    priority = weight;
    effectUntil = performance.now() + 780;
    document.querySelectorAll(".v13flare").forEach((n) => n.remove());
    const [x, y] = point(origin);
    const label = fx(
      "",
      Math.min(innerWidth - 84, Math.max(84, x)),
      Math.max(52, y - 10),
      "v13flare"
    );
    label.style.setProperty("--light", color);
    label.textContent = text;
    if (text.includes("VS")) {
      const pair = visiblePlayerEntries(state.room.game).filter(
        (e) => !e.player.eliminated && !e.player.folded
      );
      if (pair.length === 2) {
        label.classList.add("duel");
        label.innerHTML = pair
          .map((e) => avatarMarkup(state.room.users.find((u) => u.id === e.player.id)))
          .join("<b>VS</b>");
      }
    } else if (weight === 4) {
      label.classList.add("inferno");
      const shade = fx("", 0, 0, "table-shade");
      runFx(shade, [{ opacity: 0 }, { opacity: 0.65, offset: 0.22 }, { opacity: 0 }], 850);
    }
    if (weight >= 2) {
      for (let i = 0; i < 2; i++) {
        const wave = fx("", x, y, "shock-ring");
        wave.style.color = color;
        runFx(
          wave,
          [
            { opacity: 1, transform: "scale(.25)" },
            { opacity: 0, transform: "scale(" + (2.2 + weight * 0.29) + ")" },
          ],
          480 + i * 320
        );
      }
      if (weight >= 3) sample("allIn", 0.4);
    }
    if (text.includes("小王")) {
      const bolt = fx("", x, y, "frost-bolt");
      runFx(bolt, [{ opacity: 1 }, { opacity: 0.2 }, { opacity: 1 }, { opacity: 0 }], 440);
    }
    runFx(
      label,
      [
        { opacity: 0, transform: "scale(.48)" },
        { opacity: 1, transform: "scale(1.1)", offset: 0.18 },
        { opacity: 1, transform: "scale(1)", offset: 0.68 },
        { opacity: 0, transform: "translateY(-15px)" },
      ],
      weight >= 3 ? 1250 : 920
    );
    for (let i = 0; i < 10 + weight * 3; i++) {
      const a = i * 2.4,
        r = 24 + Math.random() * (32 + weight * 16);
      const spark = fx("", x, y, "v13spark");
      spark.style.background = color;
      runFx(
        spark,
        [
          { transform: "scale(.3)" },
          {
            transform:
              "translate(" +
              Math.cos(a) * r +
              "px," +
              (Math.sin(a) * r - 22) +
              "px) rotate(" +
              a +
              "rad)",
            opacity: 0,
          },
        ],
        400 + Math.random() * 420
      );
    }
    el.onlineTableShell.animate(
      [{ boxShadow: "inset 0 0 52px " + color }, { boxShadow: "inset 0 0 0 transparent" }],
      720
    );
    hit(135 + weight * 20, 0.46, 0.1, 0, 0, "game", false, 49);
  }
  function actionBurst(m) {
    if (m.kind === "open") return;
    if (m.kind === "all") {
      flare("ALL IN", "#ff6748", 4);
      return;
    }
    raises++;
    const big = m.amount >= state.room.startingChips * 0.25;
    flare(
      big ? "重注压场" : raises === 1 ? "加 注" : "连加 × " + raises,
      big || raises >= 3 ? "#ff5732" : raises === 2 ? "#ff9546" : "#ffd497",
      big ? 3 : 2
    );
  }
  function tableEffects(g) {
    const key = state.room.code + "/" + g.handNo;
    if (key !== pulseKey) {
      pulseKey = key;
      litCards.clear();
      previousAlive = 0;
      showdownPlayed = false;
      raises = 0;
    }
    if (lastPhase !== g.phase) {
      lastPhase = g.phase;
      raises = 0;
    }
    const mine = g.players[findSelfGameIndex(g)];
    if (mine && !g.presentation && !g.look && g.phase !== "complete") {
      const key = "look-" + g.phase;
      if (!litCards.has(key)) {
        litCards.add(key);
        const hole = document.querySelector(".human-hand-card .role-hole .playing-card");
        if (hole && prefsMotion() && (mine.blind || !litCards.has("seen"))) {
          if (mine.blind) {
            hole.animate(
              [
                { transform: "translateY(-10px)", boxShadow: "0 0 20px #ffe1aa" },
                { transform: "none" },
              ],
              550
            );
            sample("chips", 0.38);
          } else if (g.phase !== "bet2") {
            hole.animate(
              [
                { transform: "perspective(350px) rotateY(90deg)", opacity: 0.1 },
                { transform: "none", opacity: 1 },
              ],
              490
            );
            sample("flip", 0.48);
          }
        }
        if (mine.holeCard) litCards.add("seen");
      }
    }
    const alive = visiblePlayerEntries(g).filter(({ player: p }) => !p.folded && !p.eliminated);
    if (
      !showdownPlayed &&
      !g.presentation &&
      !g.look &&
      g.phase !== "complete" &&
      alive.length === 2 &&
      (previousAlive > 2 || g.phase === "bet2")
    ) {
      showdownPlayed = true;
      flare("巅峰对决  VS", "#ffc46a", 3);
      for (const { index } of alive)
        if (prefsMotion())
          seatFor(index)?.animate([{ boxShadow: "0 0 32px #ffa93d" }, { boxShadow: "none" }], 1200);
    }
    previousAlive = alive.length;
    if (
      g.presentation?.kind === "draw" &&
      alive.filter((e) => e.player.allIn).length >= 2 &&
      !litCards.has("show")
    ) {
      litCards.add("show");
      flare("全下对决", "#ff7356", 4);
    }
    for (const { player: p, index: i } of visiblePlayerEntries(g)) {
      const node = seatFor(i);
      if (!node) continue;
      const u = state.room.users.find((u) => u.id === p.id);
      const level = u?.revivalsUsed || 0;
      if (level > (levels.get(p.id) ?? level)) {
        flare("回溯 · " + level + " 转", "#70eeff", 3, node);
        if (prefsMotion())
          node
            .querySelector(".avatar")
            ?.animate([{ transform: "rotate(-360deg) scale(.1)" }, { transform: "none" }], 930);
      }
      levels.set(p.id, level);
      const choice = g.look?.choices?.[p.seat];
      const mode = p.folded ? "已弃"
        : choice ? {pending:"还没决定",blind:"闷牌",see:"已看牌"}[choice]
        : p.allIn ? "全下"
        : g.presentation?.kind === "initial" ? ""
        : p.blind ? "闷牌" : "已看牌";
      const avatar = node.querySelector(".avatar");
      if (avatar) {
        let tag = node.querySelector(".mode-tag");
        if (!tag) {
          tag = document.createElement("span");
          tag.className = "mode-tag";
          avatar.after(tag);
        }
        const caption = (level ? level + "转 " : "") + mode;
        if (mode === "闷牌") node.dataset.blind = "yes";
        else delete node.dataset.blind;
        if (tag.textContent !== caption) {
          tag.textContent = caption;
          tag.dataset.mode = mode;
          if (mode && prefsMotion()) tag.animate(
            [{opacity:.35,scale:".85"},{opacity:1,scale:"1.11",offset:.55},{opacity:1,scale:"1"}],
            {duration:420}
          );
        }
      }
      for (const [role, c] of [
        ["up", p.upCard],
        ["draw", p.drawCard],
      ]) {
        if (!c || c.kind === "normal") continue;
        const tone = c.kind === "wild" ? "#cf86ff" : c.rank === "BJ" ? "#ff6247" : "#79ddff";
        const face = node.querySelector(".role-" + role + " .playing-card");
        if (face) face.style.setProperty("--rare", tone);
        const token = i + role;
        if (!litCards.has(token)) {
          litCards.add(token);
          if (g.presentation)
            flare(
              c.kind === "wild" ? "✦ 赖子 ✦" : c.rank === "BJ" ? "♛ 大王" : "ϟ 小王",
              tone,
              1,
              node
            );
        }
      }
    }
  }

  function updateChips(game) {
    if (state.activeSocialTab === "chat") paintClub();
    const key = state.room.code + "-" + game.handNo,
      amount = Engine.totalPot(game);
    if (!chipHistory && state.preferences.sound) {
      const c = ensureAudioContext();
      if (c)
        for (const name of ["chips", "deal", "flip", "raise", "shuffle"])
          clip(c, "/assets/" + name + ".mp3");
    }
    const pot = el.onlinePotAmount;
    for (const b of byId("clubSeats").children)
      b.classList.toggle("active", +b.dataset.opponent === game.actorIndex);
    if (
      chipHistory?.key === key &&
      chipHistory.amount === amount &&
      game.phase === chipHistory.phase
    )
      return;
    const stacks = game.players.map((p) => p.handContribution);
    if (chipHistory?.key === key && game.phase !== "complete") {
      stacks.forEach((s, i) => {
        const delta = s - chipHistory.stacks[i];
        if (!(delta > 0)) return;
        const seat = seatFor(i),
          all = game.players[i].allIn;
        transfer(seat, pot, all ? 6 : delta > 20 ? 3 : 1);
        sample(
          all ? "allIn" : delta > 20 ? "raise" : "chips",
          0.58,
          (point(seat)[0] / innerWidth) * 2 - 1
        );
        if (all && prefsMotion())
          seat?.animate([{ boxShadow: "0 0 32px #ffbf54" }, { boxShadow: "none" }], 790);
      });
    }
    chipHistory = { key, stacks, amount, phase: game.phase };
    let pile = byId("clubPile");
    if (!pile) {
      pile = document.createElement("span");
      pile.id = "clubPile";
      pot.before(pile);
    }
    pile.innerHTML = Array.from(
      { length: Math.min(12, Math.ceil(Math.sqrt(amount) / 2)) },
      (_, i) =>
        '<i class="jeton" style="left:' +
        (i % 3) * 11 +
        "px;bottom:" +
        Math.floor(i / 3) * 3 +
        'px"></i>'
    ).join("");
  }
  function settleClub(game, won) {
    if (state.pageHidden) return;
    const triple = game.summary?.evaluations?.some((e) => e.evaluation.kind === "triple");
    const room = state.room;
    const result = settlementStory(game, room);
    requestAnimationFrame(() => {
      if (state.room?.code !== room.code || state.room?.game?.handNo !== game.handNo) return;
      if (result) {
        story(result.title, result.detail, el.onlinePotAmount, { large: true });
        const seat = seatFor(result.winner.seat);
        if (result.winner.blind && game.summary.showdown && prefsMotion()) {
          seat?.querySelector(".role-hole .playing-card")?.animate([
            { transform: "perspective(330px) rotateY(-95deg)", opacity: 0 },
            { transform: "perspective(330px) rotateY(0deg)", opacity: 1 }
          ], { duration: 560, easing: "ease-out" });
        }
      }
      for (const i of game.summary?.winners || []) {
        const seat = seatFor(i);
        transfer(el.onlinePotAmount, seat, 5);
        const [x, y] = point(seat);
        const gain = game.summary.awards.find((a) => a.playerIndex === i)?.amount;
        if (gain && prefsMotion())
          runFx(
            fx("+" + formatNumber(gain), x, y, "profit"),
            [{ opacity: 1 }, { transform: "translateY(-44px)", opacity: 0 }],
            1450
          );
        if (prefsMotion())
          seat?.animate(
            [{ boxShadow: "0 0 44px #ffc054" }, { boxShadow: "0 0 4px #fac678" }],
            1500
          );
      }
      if (triple && !result && prefsMotion()) {
        const [a, b] = point(el.onlinePotAmount);
        const natural = game.summary.evaluations.some(
          (e) => e.evaluation.kind === "triple" && e.evaluation.tier === 3
        );
        if (natural) {
          for (const duration of [850, 1480])
            runFx(
              fx("", a, b, "shock-ring"),
              [{ transform: "scale(.3)" }, { transform: "scale(3.2)", opacity: 0 }],
              duration
            );
          [523, 659, 784, 1046].forEach((f, i) => hit(f, 0.48, 0.048, i * 0.09));
        }
        runFx(
          fx(natural ? "天然三皮" : "三 皮", a, b, "triple-seal"),
          [
            { transform: "scale(.6)", opacity: 0 },
            { transform: "scale(1.05)", opacity: 1, offset: 0.23 },
            { transform: "scale(1)", opacity: 1, offset: 0.77 },
            { opacity: 0 },
          ],
          1750
        );
      }
    });
    sample("collect");
    cue(won ? "win" : "loss");
  }

  function playResultSoundForGame(game) {
    if (!game || game.phase !== "complete") {
      return;
    }
    const signature = `${state.room.code}:${game.handNo}:${game.summary?.key || ""}:${game.summary?.winners?.join(",") || ""}`;
    if (signature === state.lastResultSignature) {
      return;
    }
    state.lastResultSignature = signature;
    const selfIndex = findSelfGameIndex(game);
    const isWinner = game.summary?.winners?.includes(selfIndex);
    settleClub(game, isWinner);
  }

  function handleIncomingChat(message) {
    if (!message) {
      return;
    }
    if (message.id && message.id === state.lastChatMessageId) {
      return;
    }
    state.lastChatMessageId = message.id || state.lastChatMessageId;
    if (state.pageHidden) return;
    const isSelf = message.userId === state.room?.self?.id;
    state.pendingChatBubble = {
      userId: message.userId,
      text:
        (message.targetId ? "→ " + userName(message.targetId) + " " : "") +
        (message.kind === "emote" ? emoteLabel(message.item) : message.text),
      createdAt: Date.now(),
    };
    if (message.kind === "quick") {
      say(message.phraseId, message.voice);
    } else if (message.kind !== "emote") {
      playChatTone(isSelf ? "send" : "receive");
    }
    if (!isSelf && message.targetId === state.room?.self.id) offerReply(message);
    flushChatBubble();
    if (!isSelf && state.activeSocialTab !== "chat") {
      state.unreadChat += 1;
      renderChatUnread();
    }
  }

  function flushChatBubble() {
    if (!state.pendingChatBubble) {
      return;
    }
    const bubble = state.pendingChatBubble;
    state.pendingChatBubble = null;
    const game = state.room?.game;
    const playerIndex = game?.players.findIndex((player) => player.id === bubble.userId) ?? -1;
    if (playerIndex < 0) {
      return;
    }
    const target = seatFor(playerIndex);
    if (!target) {
      return;
    }
    target.querySelector(".seat-chat-bubble")?.remove();
    const node = document.createElement("div");
    node.className = "seat-chat-bubble";
    node.textContent = userName(bubble.userId) + " · " + bubble.text;
    target.appendChild(node);
    const r = node.getBoundingClientRect();
    if (r.left < 5 || r.right > innerWidth - 5)
      node.style.translate = (r.left < 5 ? 5 - r.left : innerWidth - 5 - r.right) + "px 0";
    if (r.top < el.onlineTableShell.getBoundingClientRect().top + 4) {
      node.style.top = "95%";
      node.style.bottom = "auto";
    }
    window.setTimeout(() => node.remove(), 3200);
  }

  function prefsMotion() {
    return !performanceLite() && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function faceArt(card) {
    const label = card.label,
      suit = card.suitSymbol;
    const n = Number(label);
    if (n >= 2 && n <= 10) {
      const points = [];
      const rows =
        n === 2 ? [16, 84] : n <= 5 ? [17, 83] : n <= 8 ? [15, 50, 85] : [12, 37, 63, 88];
      for (const y of rows) for (const x of n === 2 ? [50] : [33, 67]) points.push([x, y]);
      if ([5, 9].includes(n)) points.push([50, 50]);
      if ([7, 8, 10].includes(n)) points.push([50, n === 10 ? 24 : 32]);
      if ([8, 10].includes(n)) points.push([50, n === 10 ? 76 : 68]);
      return (
        '<svg class="pip-art" viewBox="0 0 70 100" aria-hidden="true">' +
        points
          .map(
            ([x, y]) =>
              '<text x="' +
              x * 0.7 +
              '" y="' +
              (y + 5) +
              '" transform="rotate(' +
              (y > 50 ? 180 : 0) +
              " " +
              x * 0.7 +
              " " +
              y +
              ')" text-anchor="middle" fill="currentColor" font-size="16">' +
              suit +
              "</text>"
          )
          .join("") +
        "</svg>"
      );
    }
    const royal = label !== "A";
    const crest = royal
      ? '<path d="M22 27L19 15 29 21 35 11 41 21 51 15 48 27Z" fill="#b58a40"/>'
      : "";
    return (
      '<svg class="pip-art" viewBox="0 0 70 100" aria-hidden="true"><path d="M35 6L63 50 35 94 7 50Z" stroke="#c6a36c" stroke-width=".8" fill="none"/><circle cx="35" cy="50" r="23" fill="none" stroke="#dbc597"/>' +
      crest +
      '<text x="35" y="62" text-anchor="middle" font-size="38" fill="currentColor">' +
      suit +
      '</text><text x="35" y="81" text-anchor="middle" font-size="11" fill="currentColor">' +
      label +
      "</text></svg>"
    );
  }

  function cardMarkup(card, options) {
    const opts = options || {};
    if (opts.hidden || (!card && opts.hidden)) {
      return '<div class="playing-card card-back" aria-label="暗牌"></div>';
    }
    if (!card) {
      return `<div class="playing-card is-empty" aria-label="${opts.label || "空牌位"}"></div>`;
    }
    const classes = [
      "playing-card",
      card.color === "red" ? "is-red" : "",
      card.kind !== "normal" ? "is-special" : "",
      card.kind === "wild" ? "is-wild" : "",
      opts.humanCard ? "is-human-card" : "",
      opts.publicCard ? "is-public-card" : "",
    ]
      .filter(Boolean)
      .join(" ");
    const aria = card.kind === "normal" ? `${card.suitName}${card.label}` : card.label;
    if (card.kind !== "normal") {
      const art =
        card.kind === "wild"
          ? "/assets/wildcard.svg"
          : card.rank === "BJ"
            ? "/assets/joker-color.svg"
            : "/assets/joker-mono.svg";
      return `
        <div class="${classes}" aria-label="${escapeHtml(aria)}">
          <img class="joker-art" src="${art}" alt="" draggable="false" />
          <span class="special-tag">${escapeHtml(card.label)}</span>
          <span class="special-caption">${card.kind === "wild" ? "WILD" : "JOKER"}</span>
        </div>
      `;
    }
    return `
      <div class="${classes}" aria-label="${escapeHtml(aria)}">
        <span class="card-corner"><span>${escapeHtml(card.label)}</span><span>${card.suitSymbol}</span></span>
        ${opts.humanCard ? faceArt(card) : '<span class="card-suit-large">' + card.suitSymbol + "</span>"}
        <span class="card-corner bottom"><span>${escapeHtml(card.label)}</span><span>${card.suitSymbol}</span></span>
      </div>
    `;
  }

  function miniCardSlot(card, role, options) {
    const opts = options || {};
    const publicCard = role === "up" || (role === "draw" && Boolean(card));
    const label = role === "up" ? "明" : role === "draw" && card ? "摸" : "";
    return `
      <div class="mini-card-slot role-${role} ${publicCard ? "is-face-up" : ""}">
        ${label ? `<span class="mini-card-label" aria-hidden="true">${label}</span>` : ""}
        ${cardMarkup(card, {
          hidden: opts.hidden,
          publicCard,
          label: role === "draw" ? "待摸牌" : "空牌位",
        })}
      </div>
    `;
  }

  function findSelfGameIndex(game) {
    return game.players.findIndex((player) => state.room?.self && player.id === state.room.self.id);
  }

  function visiblePlayerEntries(game) {
    return game.players
      .map((player, index) => ({ player, index }))
      .filter((entry) => !entry.player.id.startsWith("empty-"));
  }

  function rotatedPlayers(game) {
    const selfIndex = findSelfGameIndex(game);
    const visible = visiblePlayerEntries(game);
    if (selfIndex < 0) {
      return visible;
    }
    const start = visible.findIndex((entry) => entry.index === selfIndex);
    if (start < 0) {
      return visible;
    }
    return Array.from({ length: visible.length }, (_, offset) => {
      return visible[(start + offset) % visible.length];
    });
  }

  function opponentPosition(ordinal, count) {
    return ONLINE_LAYOUTS[count]?.[ordinal] || { x: 50, y: 15 };
  }

  function playerStatus(player) {
    if (player.eliminated) {
      return "筹码耗尽";
    }
    if (player.folded) {
      return "已弃牌";
    }
    if (player.allIn) {
      return "已全下";
    }
    return player.lastAction || "等待";
  }

  function seatDynamicState(player, index) {
    const isCurrent =
      ["bet1", "bet2"].includes(state.room.game.phase) && state.room.game.actorIndex === index;
    const rosterUser = state.room.users.find((entry) => entry.id === player.id);
    const connected = rosterUser ? rosterUser.connected : false;
    const isWinner = Boolean(
      state.room.game.summary && state.room.game.summary.winners.includes(index)
    );
    const status = playerStatus(player);
    const classes = [
      "seat",
      "online-player-seat",
      isCurrent ? "is-current" : "",
      player.folded ? "is-folded" : "",
      player.eliminated ? "is-eliminated" : "",
      !connected ? "is-offline" : "",
      isWinner ? "is-winner" : "",
    ]
      .filter(Boolean)
      .join(" ");
    const hiddenHole = !player.holeCard && player.hasHiddenHole;
    const cards = [
      miniCardSlot(player.holeCard, "hole", { hidden: hiddenHole }),
      miniCardSlot(player.upCard, "up"),
      miniCardSlot(player.drawCard, "draw"),
    ].join("");
    const dealer =
      state.room.game.dealerIndex === index
        ? '<span class="seat-badge" aria-label="庄家">庄</span>'
        : "";
    const turn = isCurrent
      ? '<span class="seat-badge turn-badge" aria-label="当前行动">行动</span>'
      : "";
    const offline = !connected
      ? '<span class="seat-badge offline-badge" aria-label="离线">离线</span>'
      : "";
    return {
      classes,
      status,
      connected,
      avatarUrl: rosterUser?.avatarUrl || "preset:jester",
      cards,
      badges: `${dealer}${offline}${turn}`,
      stack: formatNumber(player.stack),
      meta: `
        <span class="seat-action">${escapeHtml(status)}</span>
        <span class="seat-contribution">${
          player.roundContribution
            ? `本轮 +${formatNumber(player.roundContribution)}`
            : `本手 ${formatNumber(player.handContribution)}`
        }</span>
      `,
    };
  }

  function seatDynamicSignature(player, index, dynamic) {
    return [
      index,
      player.id,
      player.blind,
      player.hasHiddenHole,
      dynamic.status,
      dynamic.connected ? 1 : 0,
      dynamic.stack,
      player.hasHiddenHole ? 1 : 0,
      player.holeCard?.id || "",
      player.upCard?.id || "",
      player.drawCard?.id || "",
      player.roundContribution,
      player.handContribution,
      dynamic.classes,
    ].join("|");
  }

  function seatMarkup(player, index, ordinal, count) {
    const position = opponentPosition(ordinal, count);
    const dynamic = seatDynamicState(player, index);
    return `
      <article
        class="${dynamic.classes}"
        data-seat-index="${index}"
        style="--seat-x:${position.x}%;--seat-y:${position.y}%"
        aria-label="${escapeHtml(player.name)}，${formatNumber(
          player.stack
        )} 筹码，${escapeHtml(dynamic.status)}"
      >
        <div class="seat-badge-row">${dynamic.badges}</div>
        <div class="seat-topline">
          <span class="seat-look-anchor">${avatarMarkup(dynamic.avatarUrl)}</span>
          <div class="seat-identity">
            <strong>${escapeHtml(player.name)}</strong>
            <span>${dynamic.connected ? "在线" : "离线"} · 座位 ${index + 1}</span>
          </div>
          <div class="seat-stack">
            <strong>${dynamic.stack}</strong>
            <span>筹码</span>
          </div>
        </div>
        <div class="seat-cards">${dynamic.cards}</div>
        <div class="seat-meta">${dynamic.meta}</div>
      </article>
    `;
  }

  function heroCardSlot(card, role, title, caption) {
    const publicCard = role !== "hole" && Boolean(card);
    return `
      <div class="hero-card-slot role-${role} ${publicCard ? "is-face-up" : ""}">
        ${cardMarkup(card, {
          humanCard: true,
          hidden: role === "hole" && !card && caption !== "等待发牌",
          publicCard,
          label: role === "draw" ? "等待摸牌" : "空牌位",
        })}
        <div class="hero-card-label">
          <strong>${escapeHtml(title)}</strong>
          <span>${escapeHtml(caption)}</span>
        </div>
      </div>
    `;
  }

  function humanHandDynamicState(player) {
    const isCurrent =
      ["bet1", "bet2"].includes(state.room.game.phase) &&
      state.room.game.actorIndex === player.seat;
    const status = playerStatus(player);
    const dealer =
      state.room.game.dealerIndex === player.seat
        ? '<span class="hero-badge dealer">庄</span>'
        : "";
    const turn = isCurrent ? '<span class="hero-badge turn">你的回合</span>' : "";
    const classes = [
      "human-hand-card",
      isCurrent ? "is-current" : "",
      player.folded ? "is-folded" : "",
      player.eliminated ? "is-eliminated" : "",
    ]
      .filter(Boolean)
      .join(" ");
    const cards = [
      heroCardSlot(
        player.holeCard,
        "hole",
        "底牌",
        player.holeCard ? "仅你可见" : player.hasHiddenHole ? "暗牌" : "等待发牌"
      ),
      heroCardSlot(player.upCard, "up", "明牌", "桌面公开"),
      heroCardSlot(player.drawCard, "draw", "摸牌", player.drawCard ? "桌面公开" : "第一轮后"),
    ].join("");
    return {
      classes,
      status,
      cards,
      stack: formatNumber(player.stack),
      stateMarkup: `
        <div class="hero-badge-row">${dealer}${turn}</div>
        <strong>${escapeHtml(status)}</strong>
        <span>${
          player.roundContribution
            ? `本轮投入 ${formatNumber(player.roundContribution)}`
            : `本手投入 ${formatNumber(player.handContribution)}`
        }</span>
      `,
    };
  }

  function humanDynamicSignature(player, dynamic) {
    return [
      player.id,
      player.name,
      player.blind,
      player.hasHiddenHole,
      dynamic.status,
      dynamic.stack,
      player.holeCard?.id || "",
      player.upCard?.id || "",
      player.drawCard?.id || "",
      player.roundContribution,
      player.handContribution,
      dynamic.classes,
    ].join("|");
  }

  function humanHandMarkup(player) {
    const dynamic = humanHandDynamicState(player);
    const avatarUrl =
      state.room.users.find((user) => user.id === player.id)?.avatarUrl || "preset:jester";
    return `
      <article class="${dynamic.classes}" data-seat-index="${player.seat}">
        <div class="human-hand-identity">
          <span class="seat-look-anchor">${avatarMarkup(avatarUrl, "human-avatar")}</span>
          <div>
            <strong>${escapeHtml(player.name)} 的手牌</strong>
            <span>${player.eliminated ? "筹码耗尽，已退出座位" : "底牌仅你可见"}</span>
          </div>
          <div class="human-stack">
            <strong>${dynamic.stack}</strong>
            <span>筹码</span>
          </div>
        </div>
        <div class="hero-hand-cards">${dynamic.cards}</div>
        <div class="human-hand-state">${dynamic.stateMarkup}</div>
      </article>
    `;
  }

  function renderGameSeats(game) {
    const ordered = rotatedPlayers(game);
    const selfIndex = findSelfGameIndex(game);
    const self = selfIndex >= 0 ? game.players[selfIndex] : null;
    const opponents = ordered.filter((entry) => entry.index !== selfIndex);
    const rosterSignature = opponents
      .map((entry) => {
        const user = state.room.users.find((candidate) => candidate.id === entry.player.id);
        return [
          entry.index,
          entry.player.id,
          entry.player.name,
          user?.avatarUrl || "preset:jester",
        ].join(":");
      })
      .join("|");
    if (
      rosterSignature !== state.lastSeatRosterSignature ||
      el.onlineSeatLayer.children.length !== opponents.length
    ) {
      el.onlineSeatLayer.innerHTML = opponents
        .map((entry, ordinal) => seatMarkup(entry.player, entry.index, ordinal, opponents.length))
        .join("");
      byId("clubSeats").innerHTML = opponents
        .map(({ player, index }) => {
          const user = state.room.users.find((u) => u.id === player.id);
          return (
            '<button type="button" data-opponent="' +
            index +
            '" title="与' +
            escapeHtml(player.name) +
            '互动">' +
            avatarMarkup(user) +
            "<small>" +
            escapeHtml(player.name) +
            "</small></button>"
          );
        })
        .join("");
      state.lastSeatRosterSignature = rosterSignature;
      state.seatDynamicSignatures.clear();
    } else {
      opponents.forEach((entry) => {
        const article = el.onlineSeatLayer.querySelector(`[data-seat-index="${entry.index}"]`);
        if (!article) {
          return;
        }
        const dynamic = seatDynamicState(entry.player, entry.index);
        const signature = seatDynamicSignature(entry.player, entry.index, dynamic);
        if (state.seatDynamicSignatures.get(entry.index) === signature) {
          return;
        }
        article.className = dynamic.classes;
        article.setAttribute(
          "aria-label",
          `${entry.player.name}，${formatNumber(entry.player.stack)} 筹码，${dynamic.status}`
        );
        const badgeRow = article.querySelector(".seat-badge-row");
        const cardRow = article.querySelector(".seat-cards");
        const meta = article.querySelector(".seat-meta");
        const stack = article.querySelector(".seat-stack strong");
        const presence = article.querySelector(".seat-identity span");
        if (badgeRow) {
          badgeRow.innerHTML = dynamic.badges;
        }
        if (cardRow) {
          cardRow.innerHTML = dynamic.cards;
        }
        if (meta) {
          meta.innerHTML = dynamic.meta;
        }
        if (stack) {
          stack.textContent = dynamic.stack;
        }
        if (presence) {
          presence.textContent = `${dynamic.connected ? "在线" : "离线"} · 座位 ${entry.index + 1}`;
        }
        state.seatDynamicSignatures.set(entry.index, signature);
      });
    }
    const humanRosterSignature = self
      ? [
          self.id,
          self.name,
          state.room.users.find((user) => user.id === self.id)?.avatarUrl || "",
        ].join(":")
      : "";
    if (
      humanRosterSignature !== state.lastHumanRosterSignature ||
      !el.onlineHumanHandZone.querySelector(".human-hand-card")
    ) {
      el.onlineHumanHandZone.innerHTML = self ? humanHandMarkup(self) : "";
      state.lastHumanRosterSignature = humanRosterSignature;
    } else if (self) {
      const article = el.onlineHumanHandZone.querySelector(".human-hand-card");
      const dynamic = humanHandDynamicState(self);
      const signature = humanDynamicSignature(self, dynamic);
      if (article.dataset.dynamicSignature !== signature) {
        article.className = dynamic.classes;
        const cardRow = article.querySelector(".hero-hand-cards");
        const stateRow = article.querySelector(".human-hand-state");
        const stack = article.querySelector(".human-stack strong");
        const handNote = article.querySelector(".human-hand-identity > div:nth-child(2) span");
        if (cardRow) {
          cardRow.innerHTML = dynamic.cards;
        }
        if (stateRow) {
          stateRow.innerHTML = dynamic.stateMarkup;
        }
        if (stack) {
          stack.textContent = dynamic.stack;
        }
        if (handNote) {
          handNote.textContent = self.eliminated
            ? "筹码耗尽，已退出座位"
            : self.folded
              ? "本手已弃牌"
              : self.blind
                ? "暗打 · 未看牌"
                : self.holeCard
                  ? "底牌仅你可见"
                  : "底牌未翻开";
        }
        article.dataset.dynamicSignature = signature;
      }
    }
    el.onlineHumanHandZone.hidden = !self;
    el.spectatorNotice.hidden = Boolean(self);
    el.onlineTableShell.classList.toggle("is-large-table", opponents.length >= 7);
    const foldedCount = opponents.filter((entry) => entry.player.folded).length;
    const actor =
      game.actorIndex === null || game.actorIndex === undefined
        ? null
        : game.players[game.actorIndex];
    const actorLabel =
      actor?.id === state.room?.self?.id
        ? "轮到你行动"
        : actor
          ? `当前：${actor.name}`
          : "等待行动";
    el.mobileOpponentSummary.textContent = `对手 ${opponents.length}`;
    el.mobileOpponentDetail.textContent = foldedCount
      ? `${actorLabel} · ${foldedCount} 人已弃`
      : actorLabel;
    el.mobileOpponentsToggle.disabled = opponents.length === 0;
    if (opponents.length === 0 && state.opponentDrawerOpen) {
      setOpponentDrawerOpen(false);
    } else {
      syncMobileDrawers();
    }
  }

  function setOpponentDrawerOpen(open) {
    state.opponentDrawerOpen = Boolean(open);
    syncMobileDrawers();
  }

  function setMobileToolsOpen(open) {
    state.mobileToolsOpen = Boolean(open);
    syncMobileDrawers();
    if (state.mobileToolsOpen && state.room?.game) {
      renderHostControls();
      renderChat();
      renderEquity(state.room.game);
    }
  }

  function syncMobileDrawers() {
    const opponentOpen = state.opponentDrawerOpen && Boolean(state.room?.game);
    const toolsOpen = state.mobileToolsOpen && Boolean(state.room?.game);
    el.onlineTableShell.classList.toggle("opponents-open", opponentOpen);
    el.onlineActionDock.classList.toggle("mobile-tools-open", toolsOpen);
    document.body.classList.toggle("mobile-drawer-open", opponentOpen || toolsOpen);
    el.mobileOpponentsToggle.setAttribute("aria-expanded", String(opponentOpen));
    el.mobileToolsButton.setAttribute("aria-expanded", String(toolsOpen));
    el.mobileOpponentsBackdrop.hidden = !opponentOpen;
    el.mobileOpponentCloseButton.hidden = !opponentOpen;
    el.mobileToolsBackdrop.hidden = !toolsOpen;
  }

  function animatePresentationCard(game) {
    const presentation = game.presentation;
    const last = presentation?.last;
    if (!presentation || !last) {
      return;
    }
    const key = `${game.handNo}:${presentation.kind}`;
    if (state.lastPresentationKey === key && state.lastPresentationSequence === last.sequence) {
      return;
    }
    state.lastPresentationKey = key;
    state.lastPresentationSequence = last.sequence;
    playDealSound();
    if (!prefsMotion()) {
      return;
    }
    const selfIndex = findSelfGameIndex(game);
    const selector =
      last.seat === selfIndex
        ? `#onlineHumanHandZone .role-${last.slot} .playing-card`
        : `.seat[data-seat-index="${last.seat}"] .role-${last.slot} .playing-card`;
    const target = document.querySelector(selector);
    const deck = document.querySelector(".online-table-shell .mini-deck");
    if (!target || !deck) {
      return;
    }
    const targetRect = target.getBoundingClientRect();
    const deckRect = deck.getBoundingClientRect();
    if (!targetRect.width || !deckRect.width) {
      return;
    }
    const clone = document.createElement("div");
    clone.className = "playing-card card-back dealing-flight-card";
    clone.style.left = `${deckRect.left}px`;
    clone.style.top = `${deckRect.top}px`;
    clone.style.width = `${Math.min(42, targetRect.width)}px`;
    clone.style.height = `${Math.min(60, targetRect.height)}px`;
    document.body.appendChild(clone);
    target.style.visibility = "hidden";
    const deltaX = targetRect.left - deckRect.left;
    const deltaY = targetRect.top - deckRect.top;
    const animation = clone.animate(
      [
        { transform: "translate(0, 0) rotate(-8deg) scale(.8)", opacity: 0.35 },
        {
          transform: `translate(${deltaX * 0.52}px, ${
            deltaY * 0.52 - 42
          }px) rotate(5deg) scale(1.04)`,
          opacity: 1,
          offset: 0.55,
        },
        {
          transform: `translate(${deltaX}px, ${deltaY}px) rotate(0) scale(1)`,
          opacity: 1,
        },
      ],
      { duration: 360, easing: "cubic-bezier(.22,.72,.25,1)" }
    );

    animation.finished
      .catch(() => {})
      .finally(() => {
        clone.remove();
        target.style.visibility = "";
        target.classList.add("card-flip-in");
        if (last.slot !== "hole") sample("flip", 0.35);
      });
  }

  function renderGameCenter(game) {
    const actor = game.actorIndex !== null ? game.players[game.actorIndex] : null;
    el.headerRoomCode.textContent = state.room.code;
    el.onlinePhaseText.textContent = game.look
      ? "全桌选择中"
      : game.tableOver
        ? "本局结束"
        : game.presentation?.kind === "initial"
          ? game.presentation.stage === "hole" &&
            game.presentation.sequence === 0 &&
            game.reshuffledThisHand
            ? "正在重新洗牌"
            : game.presentation.stage === "hole"
              ? "正在发暗牌"
              : game.presentation.stage === "up"
                ? "正在发明牌"
                : "正在确定先手"
          : game.presentation?.kind === "draw"
            ? game.presentation.stage === "reshuffle"
              ? "第一轮加注 · 重新洗牌"
              : game.presentation.stage === "discard"
                ? "正在暗弃一张牌"
                : game.presentation.stage === "opening2"
                  ? `第三张牌先手：${game.players[game.secondOpenerIndex]?.name || "等待确定"}`
                  : "正在依次摸牌"
            : game.phase === "bet1"
              ? "第一轮下注"
              : game.phase === "bet2"
                ? "第二轮下注"
                : game.phase === "complete"
                  ? "本手结算"
                  : "等待开局";
    el.onlinePhaseDot.classList.toggle("is-complete", game.phase === "complete");
    updateChips(game);
    el.onlinePotAmount.textContent = formatNumber(Engine.totalPot(game));
    el.onlineDeckCount.textContent = `${game.deckCount ?? 0} 张`;
    el.onlineDiscardPile.classList.toggle("has-card", Boolean(game.discardCard || game.hasDiscard));
    if (game.look) {
      el.onlineTableHint.textContent = "等所有玩家决定后开始下注";
    } else if (game.tableOver) {
      el.onlineTableHint.textContent = game.tableOver.reason;
    } else if (game.presentation) {
      el.onlineTableHint.textContent =
        game.presentation.kind === "initial"
          ? game.presentation.stage === "hole" &&
            game.presentation.sequence === 0 &&
            game.reshuffledThisHand
            ? "剩余牌堆不足，正在收回 94 张牌统一重洗。"
            : "牌正从牌堆发往每位玩家，请稍候。"
          : game.presentation.stage === "reshuffle"
            ? "第一轮出现加注，剩余牌堆正在重新洗牌。"
            : game.presentation.stage === "opening2"
              ? "第二轮由第三张牌点数最大者先下注，赖子不参与先手。"
              : "第三张牌正在依次公开。";
    } else if (game.phase === "complete") {
      el.onlineTableHint.textContent = game.summary?.reason || "本手结束";
    } else if (actor) {
      el.onlineTableHint.textContent =
        actor.id === state.room.self.id ? "轮到你行动。" : `等待 ${actor.name} 行动。`;
    } else {
      el.onlineTableHint.textContent = "牌局同步中。";
    }
    const latest = (game.logs || [])
      .filter((entry) => entry.hand === game.handNo)
      .slice(-2)
      .map((entry) => entry.text);
    el.onlineMiniLog.textContent = latest.join(" ");
  }

  function renderShuffleCeremony(game) {
    const active = game?.presentation?.stage === "reshuffle";
    el.onlineShuffleCeremony.hidden = !active || performanceLite();
    if (!active) {
      state.lastShuffleCeremonyKey = "";
      return;
    }
    const key = `${game.handNo}:reshuffle`;
    if (state.lastShuffleCeremonyKey === key) {
      return;
    }
    state.lastShuffleCeremonyKey = key;
    playShuffleCeremonySound();
  }

  function sendPlayerAction(action) {
    if (!state.room?.game || state.pendingAction) {
      return;
    }
    if (action.type === "fold") foldHand();
    const requestId =
      typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    if (
      sendMessage({
        type: "action",
        handNo: state.room.game.handNo,
        requestId,
        action,
      })
    ) {
      state.pendingAction = true;
      renderActionControls();
    }
  }

  function sendEarlyFold() {
    const game = state.room?.game;
    if (!game) {
      return;
    }
    const requestId =
      typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    if (
      sendMessage({
        type: "early-fold",
        handNo: game.handNo,
        requestId,
      })
    ) {
      foldHand();
      state.pendingAction = true;
      renderActionControls();
    }
  }

  function renderOnlineTurnAlert() {
    const game = state.room?.game;
    const selfIndex = game ? findSelfGameIndex(game) : -1;
    const active =
      Boolean(game) &&
      !game.presentation &&
      selfIndex >= 0 &&
      !game.players[selfIndex].folded &&
      !game.players[selfIndex].eliminated &&
      game.actorIndex === selfIndex &&
      ["bet1", "bet2"].includes(game.phase);
    if (!active) {
      el.onlineTurnAlert.hidden = true;
      document.body.classList.remove("is-my-turn");
      if (document.title.startsWith("●")) {
        document.title = "三皮牌局 · 联机";
      }
      return;
    }
    el.onlineTurnAlert.hidden = false;
    document.body.classList.add("is-my-turn");
    const signature = `${game.handNo}:${game.phase}:${game.actorIndex}:${game.currentBet}:${game.actedThisRound.join(",")}`;
    if (signature !== state.lastTurnAlertSignature) {
      state.lastTurnAlertSignature = signature;
      el.onlineTurnAlertText.textContent =
        game.phase === "bet1" ? "第一轮，请选择操作" : "第二轮，请选择操作";
      document.title = "● 轮到你 · 三皮牌局";
      cue("turn");
      if ("vibrate" in navigator && state.preferences.sound) {
        navigator.vibrate([120, 70, 120]);
      }
    }
  }

  function setButtonDisabled(button, disabled) {
    button.disabled = Boolean(disabled);
  }

  function renderActionControls() {
    const game = state.room?.game;
    if (!game) {
      return;
    }
    const selfIndex = findSelfGameIndex(game);
    const self = selfIndex >= 0 ? game.players[selfIndex] : null;
    const isMyTurn =
      Boolean(self) &&
      !self.eliminated &&
      !self.folded &&
      game.actorIndex === selfIndex &&
      ["bet1", "bet2"].includes(game.phase);
    const canEarlyFold =
      !isMyTurn &&
      !game.presentation &&
      selfIndex >= 0 &&
      Engine.getEarlyFoldEligibility(game, selfIndex);
    el.onlineBettingControls.hidden = !isMyTurn;
    el.turnReveal.hidden = !(isMyTurn && self.blind && game.currentBet > 0 && !game.look && !game.presentation);
    el.turnReveal.disabled = state.pendingAction;
    el.onlineWaitingControls.hidden = true;
    el.onlineResultPanel.hidden = game.phase !== "complete";
    el.onlineEarlyFoldButton.hidden = !canEarlyFold;
    el.onlineTurnPanel.hidden = !!game.look;
    if (
      isMyTurn &&
      !el.onlineBettingControls.hidden &&
      game.handNo + "-" + game.phase !== el.onlineActionDock.dataset.round
    ) {
      el.onlineActionDock.dataset.round = game.handNo + "-" + game.phase;
      el.onlineActionDock.scrollTop = 0;
    }
    if (game.look) {
      el.onlineEarlyFoldButton.hidden = true;
      el.hostSkipButton.hidden = true;
      return;
    }
    if (isMyTurn) {
      const legal = Engine.getLegalActions(game, selfIndex);
      const need = Math.max(
        0,
        Engine.cashTargetFor(self, game.currentBet) - self.roundContribution
      );
      const pot = Engine.totalPot(game);
      const callAmount = Math.min(self.stack, legal.call ? legal.call.amount : need);
      el.onlineCallNeed.textContent = formatNumber(callAmount);
      el.onlineCurrentBet.textContent = formatNumber(
        Engine.cashTargetFor(self, game.currentBet)
      );
      el.onlinePotOdds.textContent =
        callAmount > 0 ? `${Math.round((callAmount / (pot + callAmount)) * 100)}%` : "—";
      el.onlineFoldButton.hidden = !legal.fold;
      el.onlineFoldButton.disabled = state.pendingAction;
      el.onlineCallButton.hidden = !legal.call;
      if (legal.call) {
        el.onlineCallButton.textContent = `${legal.call.label} ${formatNumber(legal.call.amount)}`;
        el.onlineCallButton.disabled = state.pendingAction;
      }
      el.onlineAllInButton.hidden = !legal.allIn;
      if (legal.allIn) {
        el.onlineAllInButton.textContent = `全下 ${formatNumber(legal.allIn.amount)}`;
        el.onlineAllInButton.disabled = state.pendingAction;
      }
      el.onlineRaiseControl.hidden = !legal.raise;
      if (legal.raise) {
        const slider = el.onlineRaiseSlider;
        slider.min = String(legal.raise.min);
        slider.max = String(legal.raise.max);
        slider.step = String(legal.raise.step);
        el.onlineRaiseInput.min = String(legal.raise.min);
        el.onlineRaiseInput.max = String(legal.raise.max);
        el.onlineRaiseInput.step = String(legal.raise.step);
        const value = Number(slider.value);
        if (!Number.isFinite(value) || value < legal.raise.min || value > legal.raise.max) {
          slider.value = String(legal.raise.min);
        }
        if (document.activeElement !== el.onlineRaiseInput) {
          el.onlineRaiseInput.value = slider.value;
        }
        el.onlineRaiseLabel.textContent = `${legal.raise.label}到`;
        el.onlineRaiseButton.textContent = legal.raise.label;
        el.onlineRaiseButton.disabled = state.pendingAction;
        slider.disabled = state.pendingAction;
        updateOnlineRaiseDisplay();
      }
      el.onlineTurnEyebrow.textContent =
        game.phase === "bet1" ? "第一轮 · 轮到你" : "第二轮 · 轮到你";
      el.onlineTurnTitle.textContent = self.blind ? "闷牌 · 实付半注" : "已看 · 选择行动";
      el.onlineTurnDescription.textContent = self.blind
        ? "显示本人实付金额，下注 20 等同已看 40。"
        : self.blindCredit
          ? "本轮保留闷牌的双倍额度，多计 " + formatNumber(self.blindCredit) + "。之后实付按原价。"
          : "已看按桌面标准支付。全下后仍可赢得全部底池。";
      el.hostSkipButton.hidden = true;
      el.onlineEarlyFoldButton.hidden = true;
      return;
    }

    if (game.presentation) {
      el.onlineWaitingControls.hidden = false;
      el.onlineTurnEyebrow.textContent = "发牌动画";
      el.onlineTurnTitle.textContent =
        game.presentation.kind === "initial" ? "正在发牌" : "正在依次摸牌";
      el.onlineTurnDescription.textContent = "动画完成后才会开放下注操作。";
      el.onlineWaitingTitle.textContent = "请稍候";
      el.onlineWaitingDescription.textContent = "所有玩家会看到同一套发牌顺序。";
      el.hostSkipButton.hidden = true;
      el.onlineEarlyFoldButton.hidden = true;
      return;
    }

    if (game.phase === "complete") {
      el.onlineTurnEyebrow.textContent = game.tableOver ? "本桌结束" : "本手结算";
      el.onlineTurnTitle.textContent = game.tableOver ? game.tableOver.reason : "等待下一手";
      el.onlineTurnDescription.textContent = game.tableOver
        ? "房主可以重新开一局。"
        : "结算结束后会自动开始下一手，房主可以暂停或立即开始。";
      return;
    }

    el.onlineWaitingControls.hidden = false;
    const actor = game.actorIndex !== null ? game.players[game.actorIndex] : null;
    el.onlineTurnEyebrow.textContent = self
      ? game.phase === "bet2"
        ? "第二轮下注"
        : "第一轮下注"
      : "旁观模式";
    el.onlineTurnTitle.textContent = actor ? `等待 ${actor.name} 行动` : "等待牌局继续";
    el.onlineTurnDescription.textContent = self?.folded
      ? "你已弃牌，本手结束后可以等待下一手。"
      : self?.eliminated
        ? "筹码耗尽，下一手将作为旁观者。"
        : "联机状态会自动同步。";
    el.onlineWaitingTitle.textContent = actor ? `${actor.name} 正在决策` : "等待房主";
    el.onlineWaitingDescription.textContent = actor
      ? "断线玩家不会自动弃牌，房主可以手动跳过。"
      : "请等待牌局开始。";
    el.hostSkipButton.hidden = !(
      state.room.self.isHost &&
      actor &&
      actor.id !== state.room.self.id
    );
  }

  function renderLook(room) {
    const l = room.game?.look;
    el.lookPanel.hidden = !l;
    if (!l) return;
    const waiting = !l.eligible || l.choice;
    const choices = Object.values(l.choices);
    el.lookClock.textContent = choices.filter(choice => choice !== "pending").length + " / " + choices.length;
    el.lookTitle.textContent = waiting
      ? l.choice === "blind" ? "已选闷牌" : l.choice ? "已看牌" : "等待其他玩家"
      : "开局 · 要看底牌吗？";
    el.lookBlind.hidden = !l.canBlind;
    el.lookNote.textContent = waiting
      ? "全桌选完后开始下注。"
      : l.canBlind ? "闷牌实付 20 等同已看 40。选好后，等其他玩家就绪。"
        : "本桌下注上限不足两倍底注，请选择看牌。";
    el.lookActions.hidden = !!waiting;
    if (
      l.eligible &&
      !waiting &&
      el.lookPanel.dataset.key !== room.code + room.game.handNo + l.phase
    ) {
      el.lookPanel.dataset.key = room.code + room.game.handNo + l.phase;
      el.onlineActionDock.scrollTop = 0;
      setMobileToolsOpen(false);
      setOpponentDrawerOpen(false);
      cue("turn");
    }
  }

  function updateOnlineRaiseDisplay() {
    el.onlineRaiseValue.textContent = formatNumber(Number(el.onlineRaiseSlider.value));
    if (document.activeElement !== el.onlineRaiseInput) {
      el.onlineRaiseInput.value = el.onlineRaiseSlider.value;
    }
  }

  function setQuickRaise(kind) {
    const game = state.room?.game;
    const selfIndex = game ? findSelfGameIndex(game) : -1;
    if (selfIndex < 0) {
      return;
    }
    const legal = Engine.getLegalActions(game, selfIndex);
    if (!legal.raise) {
      return;
    }
    const self = game.players[selfIndex];
    const pot = Engine.totalPot(game);
    const need = Math.max(
      0,
      Engine.cashTargetFor(self, game.currentBet) - self.roundContribution
    );
    const step = legal.raise.step;
    let target = legal.raise.min;
    if (kind === "half") {
      target = Engine.cashTargetFor(self, game.currentBet) + (pot + need) * 0.5;
    } else if (kind === "pot") {
      target = Engine.cashTargetFor(self, game.currentBet) + pot + need;
    } else if (kind === "max") {
      target = legal.raise.max;
    }
    target = Math.round(target / step) * step;
    el.onlineRaiseSlider.value = String(clamp(target, legal.raise.min, legal.raise.max));
    updateOnlineRaiseDisplay();
  }

  function commitOnlineRaiseInput() {
    const slider = el.onlineRaiseSlider;
    const min = Number(slider.min);
    const max = Number(slider.max);
    const step = Math.max(1, Number(slider.step) || 1);
    const raw = Number(el.onlineRaiseInput.value);
    const safe = Number.isFinite(raw) ? raw : min;
    const rounded = Math.round(clamp(safe, min, max) / step) * step;
    slider.value = String(clamp(rounded, min, max));
    el.onlineRaiseInput.value = slider.value;
    updateOnlineRaiseDisplay();
  }

  function renderResult(game) {
    if (game.phase !== "complete" || !game.summary) {
      return;
    }
    const summary = game.summary;
    const self = state.room.self;
    const selfAward = summary.awards.find((award) => award.playerId === self.id);
    const selfPlayer = game.players.find((player) => player.id === self.id);
    const selfUser = state.room.users.find((user) => user.id === self.id);
    el.onlineResultEyebrow.textContent = game.tableOver ? "本桌结束" : "本手结算";
    if (game.tableOver?.status === "won" && game.tableOver.winnerId === self.id) {
      el.onlineResultTitle.textContent = "你赢下了整桌";
    } else if (selfPlayer?.eliminated) {
      el.onlineResultTitle.textContent = selfUser?.rewindEligible
        ? `${selfUser.rewindStage}转回溯者 · 下一手自动复活`
        : "筹码耗尽，已退出座位";
    } else if (selfAward && summary.tiedShowdown) {
      el.onlineResultTitle.textContent = `平局分池，你获得 ${formatNumber(selfAward.amount)} 筹码`;
    } else if (selfAward) {
      el.onlineResultTitle.textContent = `你赢得 ${formatNumber(selfAward.amount)} 筹码`;
    } else if (summary.tiedShowdown) {
      el.onlineResultTitle.textContent = "并列最大，底池已平均分池";
    } else if (summary.awards.length === 1) {
      el.onlineResultTitle.textContent = `${summary.awards[0].name} 收下底池`;
    } else {
      el.onlineResultTitle.textContent = "本手结算";
    }
    el.onlineResultPot.textContent = formatNumber(summary.potTotal);
    el.onlineResultAwards.innerHTML = summary.awards
      .map(
        (award) =>
          `<span class="award-chip">${escapeHtml(award.name)} <strong>+${formatNumber(
            award.amount
          )}</strong></span>`
      )
      .join("");
    const evaluations = summary.evaluations.length
      ? summary.evaluations
          .map((entry) => {
            const cards = entry.cards.map((card) => Engine.cardText(card)).join(" ");
            return `<div class="result-detail-line"><span>${escapeHtml(
              entry.name
            )} · ${escapeHtml(entry.evaluation.description)}</span><span>${escapeHtml(
              cards
            )}</span></div>`;
          })
          .join("")
      : `<div class="result-detail-line"><span>${escapeHtml(
          summary.reason
        )}</span><span>无需开牌</span></div>`;
    const pots = summary.settlements
      .map((pot) => {
        const names = pot.winners.map((index) => game.players[index].name).join("、");
        return `<div class="result-detail-line"><span>${"底池"} · ${
          pot.tiedShowdown ? "并列最大，平均分池" : escapeHtml(names)
        }</span><span>${formatNumber(pot.amount)}</span></div>`;
      })
      .join("");
    el.onlineResultDetailBody.innerHTML = evaluations + pots;
    el.onlineResultPanel.classList.toggle("is-loss", Boolean(selfPlayer?.eliminated));
    el.onlineResultPanel.classList.toggle("is-victory", game.tableOver?.winnerId === self.id);
    updateCountdown();
  }

  function updateCountdown() {
    const room = state.room;
    if (room?.game) {
      renderLook(room);
    }
    if (!room?.game || room.game.phase !== "complete" || !room.nextHandAt) {
      el.onlineNextHint.textContent = room?.paused
        ? "自动续手已暂停，等待房主继续。"
        : room?.game?.tableOver
          ? "本桌牌局已经结束。"
          : room?.waitingReturn
            ? "等待离线玩家重连后自动回溯。"
            : "等待下一手。";
      return;
    }
    const remaining = Math.max(0, Math.ceil((room.nextHandAt - Date.now()) / 1000));
    el.onlineNextHint.textContent = `${remaining} 秒后自动开始下一手${
      room.paused ? "（房主已暂停）" : ""
    }`;
  }

  function renderHostControls() {
    const compactToolsHidden =
      !state.mobileToolsOpen &&
      (window.matchMedia("(max-width: 720px)").matches ||
        window.matchMedia(
          "(max-width: 1100px) and (max-height: 600px) and (orientation: landscape)"
        ).matches);
    if (compactToolsHidden) {
      return;
    }
    const room = state.room;
    const game = room?.game;
    const isHost = room.self?.isHost;
    el.hostControls.hidden = !isHost || Boolean(room.game?.presentation);
    el.hostPauseButton.hidden = !game || game.phase !== "complete" || Boolean(room.paused);
    el.hostResumeButton.hidden = !game || game.phase !== "complete" || !room.paused;
    el.hostStartNowButton.hidden = !game || game.phase !== "complete" || Boolean(game.tableOver);
    byId("endMatch").hidden = el.hostStartNowButton.hidden;
    el.hostRestartButton.hidden = !game?.tableOver;
    el.nextMatchSettings.hidden = !isHost || !game?.tableOver;
    if (document.activeElement !== el.nextAnteInput) {
      el.nextAnteInput.value = String(room.ante ?? 10);
    }
    if (document.activeElement !== el.nextStartingChipsInput) {
      el.nextStartingChipsInput.value = String(room.startingChips ?? 1000);
    }
    if (document.activeElement !== el.nextBetCapInput) {
      el.nextBetCapInput.value = String(room.betCap ?? 0);
    }
    const gameTargets = room.users.filter((user) => user.id !== room.self.id && user.seat !== null && (!game?.look || game.look.choices[user.seat] === "pending"));
    el.hostTargetSelect.innerHTML = gameTargets.length
      ? gameTargets
          .map(
            (user) =>
              `<option value="${escapeHtml(user.id)}">${escapeHtml(user.name)}${
                user.connected ? "" : "（离线）"
              }</option>`
          )
          .join("")
      : '<option value="">暂无可管理人员</option>';
    el.hostRemoveButton.disabled = !gameTargets.length;
    const transferable = room.users.filter((user) => user.id !== room.self.id && user.connected);
    el.hostTransferButton.disabled = !transferable.length;
  }

  function renderChatUnread() {
    el.chatUnreadBadge.hidden = state.unreadChat <= 0;
    el.chatUnreadBadge.textContent = String(Math.min(99, state.unreadChat));
  }

  function setSocialTab(tab) {
    state.activeSocialTab = tab;
    const equityActive = tab === "equity";
    el.equityTab.classList.toggle("is-active", equityActive);
    el.chatTab.classList.toggle("is-active", !equityActive);
    el.equityTab.setAttribute("aria-selected", String(equityActive));
    el.chatTab.setAttribute("aria-selected", String(!equityActive));
    el.equityPanel.hidden = !equityActive;
    el.chatPanel.hidden = equityActive;
    if (!equityActive) {
      state.unreadChat = 0;
      renderChatUnread();
      renderChat(true);
    } else if (state.room?.game) {
      renderEquity(state.room.game, true);
    }
  }

  function emoteLabel(item) {
    return props[item] || "互动";
  }

  function renderChat(force = false) {
    const chat = state.room?.chat;
    if (!chat) {
      return;
    }
    if (state.activeSocialTab !== "chat" && !force) {
      return;
    }
    const messages = chat.messages || [];
    const signature = [
      chat.enabled ? 1 : 0,
      chat.muted ? 1 : 0,
      state.room.self?.id || "",
      state.room.users
        .map(
          (user) =>
            `${user.id}:${user.name}:${user.avatarUrl || ""}:${
              user.connected ? 1 : 0
            }:${user.chatMuted ? 1 : 0}`
        )
        .join(","),
      messages
        .map(
          (message) =>
            `${message.id}:${message.userId || ""}:${message.targetId || ""}:${
              message.kind || ""
            }:${message.text || ""}`
        )
        .join(","),
    ].join("|");
    if (!force && signature === state.chatRenderSignature) {
      return;
    }
    state.chatRenderSignature = signature;
    el.chatDisabledNotice.hidden = chat.enabled;
    el.chatInput.disabled = !chat.enabled || chat.muted;
    el.chatSendButton.disabled = !chat.enabled || chat.muted;
    Array.from(el.quickPhraseBar.querySelectorAll("button")).forEach((button) => {
      button.disabled = !!button.dataset.phraseId && (!chat.enabled || chat.muted);
    });
    Array.from(document.querySelectorAll(".emote-button")).forEach((button) => {
      button.disabled = !chat.enabled || chat.muted;
    });
    el.chatStatusText.textContent = chat.muted
      ? "你已被房主禁言"
      : chat.enabled
        ? "最近 50 条消息仅在本房间保留"
        : "房主已关闭聊天";

    const previousTarget = el.emoteTarget.value;
    const targets = state.room.users.filter((user) => user.id !== state.room.self.id);
    el.emoteTarget.innerHTML = targets.length
      ? targets
          .map(
            (user) =>
              `<option value="${escapeHtml(user.id)}">${escapeHtml(
                user.name
              )}${user.connected ? "" : "（离线）"}</option>`
          )
          .join("")
      : '<option value="">暂无目标</option>';
    el.emoteTarget.insertAdjacentHTML("afterbegin", '<option value="">全桌</option>');
    el.emoteTarget.value = targets.some((u) => u.id === previousTarget) ? previousTarget : "";
    paintClub();
    el.emoteTarget.disabled = !chat.enabled || chat.muted || !targets.length;

    const currentUserMap = new Map(state.room.users.map((user) => [user.id, user]));
    el.chatMessages.innerHTML = messages.length
      ? messages
          .map((message) => {
            if (message.kind === "system") {
              return `
                <article class="chat-message chat-system-message">
                  <div class="chat-message-body">
                    <div class="chat-message-head">
                      <strong>系统</strong>
                      <time>${formatClock(message.createdAt)}</time>
                    </div>
                    <div class="chat-message-text">${escapeHtml(message.text)}</div>
                  </div>
                </article>`;
            }
            const sender = currentUserMap.get(message.userId) || {
              name: message.name,
              avatarUrl: message.avatarUrl,
            };
            const text =
              message.kind === "emote"
                ? `${sender.name} 向 ${
                    currentUserMap.get(message.targetId)?.name || "玩家"
                  } 扔了${emoteLabel(message.item)}`
                : (message.targetId ? "→ " + userName(message.targetId) + " " : "") + message.text;
            return `
              <article class="chat-message">
                ${avatarMarkup(sender.avatarUrl || "preset:jester")}
                <div class="chat-message-body">
                  <div class="chat-message-head">
                    <strong>${escapeHtml(sender.name)}</strong>
                    <time>${formatClock(message.createdAt)}</time>
                  </div>
                  <div class="chat-message-text ${
                    message.kind === "quick"
                      ? "is-quick"
                      : message.kind === "emote"
                        ? "is-emote"
                        : ""
                  }">${escapeHtml(text)}</div>
                </div>
              </article>
            `;
          })
          .join("")
      : '<p class="equity-note">还没有人说话，先打个招呼吧。</p>';
    el.chatMessages.scrollTop = el.chatMessages.scrollHeight;

    const isHost = state.room.self?.isHost;
    el.hostChatControls.hidden = !isHost;
    el.hostToggleChatButton.textContent = chat.enabled ? "关闭聊天" : "开启聊天";
    const mgmtTargets = state.room.users.filter((user) => user.id !== state.room.self.id);
    el.chatModerationTarget.innerHTML = mgmtTargets.length
      ? mgmtTargets
          .map(
            (user) =>
              `<option value="${escapeHtml(user.id)}">${escapeHtml(
                user.name
              )}${user.chatMuted ? "（已禁言）" : ""}</option>`
          )
          .join("")
      : '<option value="">暂无可管理玩家</option>';
    [el.hostMuteButton, el.hostUnmuteButton].forEach((button) => {
      button.disabled = !mgmtTargets.length;
    });
  }

  function renderEquity(game, force = false) {
    if (state.activeSocialTab !== "equity" && !force) {
      return;
    }
    const selfIndex = findSelfGameIndex(game);
    const self = selfIndex >= 0 ? game.players[selfIndex] : null;
    const signature = JSON.stringify([
      self?.id || "",
      self?.holeCard?.id || "",
      self?.upCard?.id || "",
      self?.drawCard?.id || "",
      game.presentation?.kind || "",
      game.equity?.sampleCount || 0,
      ...(game.equity?.players || []).map((entry) => [
        entry.playerIndex,
        game.players[entry.playerIndex]?.name || "",
        entry.equity,
      ]),
    ]);
    if (!force && signature === state.equityRenderSignature) {
      return;
    }
    state.equityRenderSignature = signature;
    if (!self || !game.equity) {
      el.equityHandLabel.textContent =
        self?.blind || game.look
          ? "未看底牌 · 暂停估算"
          : game.presentation
            ? "等待发牌"
            : "暂无估算";
      el.equitySample.textContent = "基于公开信息估算";
      el.equityBars.innerHTML =
        '<p class="equity-note">完成本轮发牌后会显示所有活跃玩家的估算赢面。</p>';
      return;
    }
    const cards = [self.holeCard, self.upCard, self.drawCard].filter(Boolean);
    if (cards.length === 3) {
      const hand = Engine.evaluateHand(cards);
      el.equityHandLabel.textContent = hand.description;
    } else {
      el.equityHandLabel.textContent = `${cards.length} 张已知牌`;
    }
    el.equitySample.textContent = `${game.equity.sampleCount} 次抽样`;
    el.equityBars.innerHTML = game.equity.players
      .map((entry) => {
        const player = game.players[entry.playerIndex];
        return `
          <div class="equity-row">
            <span class="equity-name ${
              player.id === self.id ? "is-self" : ""
            }">${escapeHtml(player.id === self.id ? "你" : player.name)}</span>
            <span class="equity-track"><span class="equity-fill" style="width:${entry.equity}%"></span></span>
            <span class="equity-value">${entry.equity}%</span>
          </div>
        `;
      })
      .join("");
  }

  function renderProfile(room) {
    if (!room.self) {
      return;
    }
    const signature = `${room.self.avatarUrl || "preset:jester"}:${room.self.name}`;
    if (signature === state.lastProfileSignature) {
      el.selfProfileAvatar.title = room.self.name;
      return;
    }
    state.lastProfileSignature = signature;
    el.selfProfileAvatar.innerHTML = "";
    renderProfileAvatar(el.selfProfileAvatar, room.self.avatarUrl);
    el.selfProfileAvatar.title = room.self.name;
  }

  function renderLobby() {
    const room = state.room;
    state.opponentDrawerOpen = false;
    state.mobileToolsOpen = false;
    el.mobileToolsButton.hidden = true;
    syncMobileDrawers();
    el.lookPanel.hidden = true;
    el.onlineTurnAlert.hidden = true;
    document.body.classList.remove("is-my-turn");
    if (document.title.startsWith("●")) {
      document.title = "三皮牌局 · 联机";
    }
    el.lobbyArea.hidden = false;
    el.onlineGameArea.hidden = true;
    el.headerRoomCode.textContent = room.code;
    renderProfile(room);
    el.seatCapText.textContent = room.seatCap;
    el.seatedPlayerCount.textContent = room.seats.filter(Boolean).length;
    el.lobbyRoomStatus.textContent = room.status === "matchOver" ? "上一局结束" : "等待开局";
    const stakeText = `每人本钱 ${formatNumber(
      room.startingChips
    )} · 底注 ${formatNumber(room.ante)} · 单注封顶 ${
      room.betCap > 0 ? formatNumber(room.betCap) : "无上限"
    }`;
    el.lobbyLead.textContent =
      room.seats.filter(Boolean).length < 2
        ? `至少还需要一名玩家入座。当前 ${stakeText}。`
        : `玩家已入座，当前 ${stakeText}，房主可以开始第一手。`;
    const shareUrl = `${location.origin}/room/${room.code}`;
    el.shareUrlText.textContent = shareUrl;
    el.lobbySeats.innerHTML = room.seats
      .map((seatUser, seatIndex) => {
        if (!seatUser) {
          return `
            <div class="lobby-seat is-empty">
              <span>座位 ${seatIndex + 1} · 等待玩家</span>
            </div>
          `;
        }
        const user = room.users.find((entry) => entry.id === seatUser.userId);
        return `
          <div class="lobby-seat ${user?.isSelf ? "is-self" : ""} ${
            user?.connected ? "" : "is-offline"
          }">
            ${user?.isHost ? '<span class="seat-role">房主</span>' : ""}
            ${avatarMarkup(seatUser.avatarUrl || "preset:jester")}
            <div>
              <strong>${escapeHtml(seatUser.name)}${user?.isSelf ? "（你）" : ""}</strong>
              <span>${user?.connected ? "已连接" : "离线"} · 座位 ${seatIndex + 1}</span>
            </div>
          </div>
        `;
      })
      .join("");
    const spectators = room.spectators;
    const sidePeople = spectators.concat(room.rewinders || []);
    el.spectatorCount.textContent = `${sidePeople.length} 人`;
    el.spectatorList.innerHTML = sidePeople.length
      ? sidePeople
          .map(
            (user) =>
              `<div class="spectator-item">${avatarMarkup(
                user.avatarUrl
              )}<b>${escapeHtml(user.name)}${user.isSelf ? "（你）" : ""}</b><span>${
                user.rewindEligible
                  ? `${user.rewindStage}转回溯者`
                  : user.connected
                    ? "旁观中"
                    : "离线"
              }</span></div>`
          )
          .join("")
      : '<div class="spectator-item">暂无旁观者<span>—</span></div>';

    const isHost = room.self?.isHost;
    el.lobbyStartButton.hidden = !isHost;
    el.lobbyStartButton.disabled = room.seats.filter(Boolean).length < 2;
    el.lobbyStakeSettings.hidden = !isHost;
    if (document.activeElement !== el.lobbyAnteInput) {
      el.lobbyAnteInput.value = String(room.ante ?? 10);
    }
    if (document.activeElement !== el.lobbyStartingChipsInput) {
      el.lobbyStartingChipsInput.value = String(room.startingChips ?? 1000);
    }
    if (document.activeElement !== el.lobbyBetCapInput) {
      el.lobbyBetCapInput.value = String(room.betCap ?? 0);
    }
    el.hostHint.textContent = isHost
      ? room.seats.filter(Boolean).length < 2
        ? "至少需要两名在座玩家才能开局。"
        : "所有人入座后即可开始，牌局开始后加入者会先旁观。"
      : "等待房主开始牌局。";
    el.lobbyHostTargetSelect.parentElement.hidden = !isHost;
    const targets = room.users.filter((user) => user.id !== room.self.id && user.seat !== null);
    el.lobbyHostTargetSelect.innerHTML = targets.length
      ? targets
          .map(
            (user) =>
              `<option value="${escapeHtml(user.id)}">${escapeHtml(user.name)}${
                user.connected ? "" : "（离线）"
              }</option>`
          )
          .join("")
      : '<option value="">暂无可管理人员</option>';
    el.lobbyRemoveButton.hidden = !isHost;
    el.lobbyRemoveButton.disabled = !targets.length;
    el.transferHostButton.hidden = !isHost;
    el.transferHostButton.disabled = !room.users.some(
      (user) => user.id !== room.self.id && user.connected
    );
    renderChat();
  }

  function renderGame() {
    const room = state.room;
    const game = room.game;
    el.lobbyArea.hidden = true;
    el.onlineGameArea.hidden = false;
    el.mobileToolsButton.hidden = false;
    el.headerRoomCode.textContent = room.code;
    renderProfile(room);
    renderGameSeats(game);
    tableEffects(game);
    renderGameCenter(game);
    renderShuffleCeremony(game);
    renderLook(room);
    renderActionControls();
    renderResult(game);
    renderHostControls();
    renderEquity(game);
    renderChat();
    renderOnlineTurnAlert();
    const remaining = game.players.filter((player) => !player.eliminated).length;
    el.onlineRemainingText.textContent = `剩余 ${remaining} 人`;
    el.onlineStakesText.textContent = `本钱 ${formatNumber(
      state.room.startingChips
    )} · 底注 ${formatNumber(state.room.ante)} · 单注封顶 ${
      state.room.betCap > 0 ? formatNumber(state.room.betCap) : "无上限"
    }`;
    animatePresentationCard(game);
  }

  function render() {
    if (!state.room) {
      return;
    }
    if (!state.room.game) {
      renderLobby();
    } else {
      renderGame();
    }
  }

  function showToast(message) {
    el.onlineToast.textContent = message;
    el.onlineToast.hidden = false;
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => {
      el.onlineToast.hidden = true;
    }, 3000);
  }

  async function copyInviteLink() {
    const link = `${location.origin}/room/${state.room?.code || state.roomCode}`;
    try {
      await navigator.clipboard.writeText(link);
      showToast("邀请链接已复制");
    } catch {
      showToast(`邀请链接：${link}`);
    }
  }

  function openRenameDialog() {
    if (!state.room?.self) {
      return;
    }
    el.renameInput.value = state.room.self.name;
    state.draftAvatars.rename = state.room.self.avatarUrl || "preset:jester";
    renderAvatarPickers();
    el.renameError.hidden = true;
    if (typeof el.renameDialog.showModal === "function") {
      el.renameDialog.showModal();
    } else {
      el.renameDialog.setAttribute("open", "");
    }
  }

  async function uploadProfileAvatar(avatar) {
    const response = await fetch("/api/profile/avatar", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${state.token}`,
      },
      body: JSON.stringify({ avatar }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload.error || "头像更新失败。");
    }
    return payload.avatarUrl;
  }

  async function submitRename(event) {
    event.preventDefault();
    const name = el.renameInput.value.trim();
    if (!name) {
      return;
    }
    el.renameError.hidden = true;
    try {
      const avatar = state.draftAvatars.rename;
      await uploadProfileAvatar(avatar);
      if (sendMessage({ type: "rename", name })) {
        state.pendingProfileUpdate = { name, avatar };
        el.renameDialog.close();
      }
    } catch (error) {
      el.renameError.textContent = error.message;
      el.renameError.hidden = false;
    }
  }

  function leaveRoom() {
    if (!window.confirm("确定离开这个联机房间吗？本手中的座位会在本手结束后释放。")) {
      return;
    }
    sendMessage({ type: "leave" });
    state.intentionalClose = true;
    clearTimeout(state.reconnectTimer);
    state.socket?.close();
    removeSession(state.roomCode);
    location.href = "/online.html";
  }

  function sendHostCommand(type, extra) {
    sendMessage(Object.assign({ type }, extra || {}));
  }

  function stakeSettingsFrom(inputAnte, inputCap, inputStartingChips) {
    return {
      ante: Number(inputAnte.value),
      betCap: Number(inputCap.value),
      startingChips: Number(inputStartingChips.value),
    };
  }

  function selectedHostTarget(select) {
    return select.value || null;
  }

  function applyOnlinePreferences() {
    syncMix();
    const lite = performanceLite();
    el.onlineSoundToggle.setAttribute("aria-pressed", String(state.preferences.sound));
    el.onlineSoundToggle.textContent = state.preferences.sound ? "♪" : "×";
    el.onlineSoundToggle.title = state.preferences.sound ? "关闭声音和语音" : "开启声音和语音";
    el.onlineMotionToggle.setAttribute("aria-pressed", String(!lite));
    el.onlineMotionToggle.textContent = lite ? "静" : "◌";
    el.onlineMotionToggle.title = lite ? "开启完整特效" : "切换流畅模式";
    el.chatLocalMuteButton.textContent = state.preferences.localChatMuted
      ? "取消本地静音"
      : "本地静音";
    document.documentElement.classList.toggle("performance-lite", lite);
    document.body.classList.toggle("performance-lite", lite);
    document.body.classList.toggle("no-motion", lite);
    if (lite) {
      document
        .querySelectorAll(".dealing-flight-card, .flying-emote")
        .forEach((node) => node.remove());
      document
        .querySelectorAll(".card-flip-in")
        .forEach((node) => node.classList.remove("card-flip-in"));
    }
  }

  function toggleSoundPreference() {
    state.preferences.sound = !state.preferences.sound;
    savePreferences();
    applyOnlinePreferences();
    showToast(state.preferences.sound ? "声音已开启" : "声音已关闭");
  }

  function toggleMotionPreference() {
    state.preferences.effectsChosen = true;
    const nextLite = !performanceLite();
    state.preferences.performanceMode = nextLite ? "lite" : "full";
    state.preferences.motion = !nextLite;
    savePreferences();
    applyOnlinePreferences();
    state.lastSeatRosterSignature = "";
    state.lastHumanRosterSignature = "";
    state.lastPresentationKey = "";
    state.lastPresentationSequence = 0;
    state.chatRenderSignature = "";
    state.equityRenderSignature = "";
    scheduleRender();
    showToast(nextLite ? "已切换为流畅模式" : "已开启完整特效");
  }

  function toggleLocalChatMute() {
    state.preferences.localChatMuted = !state.preferences.localChatMuted;
    savePreferences();
    applyOnlinePreferences();
  }

  function handleVisibilityChange() {
    state.pageHidden = document.hidden;
    syncMix();
    if (state.pageHidden) {
      byId("retort").hidden = true;
      if (state.renderFrame !== null) {
        window.cancelAnimationFrame(state.renderFrame);
        state.renderFrame = null;
      }
      state.audioContext?.suspend?.().catch(() => {});
      return;
    }
    scheduleRender();
    flushChatBubble();
  }

  function bindEvents() {
    el.createRoomForm?.addEventListener("submit", createRoom);
    el.joinRoomForm?.addEventListener("submit", joinRoom);
    el.identityPin?.addEventListener("input", () => {
      const pin = normalizeIdentityPin(el.identityPin.value);
      if (el.identityPin.value !== pin) {
        el.identityPin.value = pin;
      }
      setIdentityError("");
      refreshIdentityUi();
      if (state.identity && pin.length === 6) {
        verifyIdentityPin();
      }
    });
    el.identityPin?.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") {
        return;
      }
      event.preventDefault();
      if (!state.identity) {
        (el.createRoomPanel.hidden ? el.joinName : el.createName).focus();
        return;
      }
      verifyIdentityPin().then((verified) => {
        if (verified) {
          (el.createRoomPanel.hidden ? el.joinRoomButton : el.createRoomButton).focus();
        }
      });
    });
    el.resetIdentityButton?.addEventListener("click", resetLocalIdentity);
    el.mobileOrientationButton.addEventListener("click", () => {
      const next =
        state.orientation === "auto"
          ? "portrait"
          : state.orientation === "portrait"
            ? "landscape"
            : "auto";
      setOrientationPreference(next);
    });
    el.orientationModeSelect.addEventListener("change", () => {
      setOrientationPreference(el.orientationModeSelect.value);
    });
    el.orientationAutoButton.addEventListener("click", () => {
      setOrientationPreference("auto", false);
    });
    [
      ["create", el.createAvatarFile],
      ["join", el.joinAvatarFile],
      ["rename", el.renameAvatarFile],
    ].forEach(([mode, input]) => {
      input?.addEventListener("change", () => {
        applyAvatarFile(mode, input.files?.[0]);
        input.value = "";
      });
    });
    [el.createPresetAvatars, el.joinPresetAvatars, el.renamePresetAvatars].forEach((container) => {
      container?.addEventListener("click", (event) => {
        const button = event.target.closest("[data-preset]");
        if (!button) {
          return;
        }
        const mode = button.dataset.avatarMode;
        state.draftAvatars[mode] = `preset:${button.dataset.preset}`;
        renderAvatarPickers();
      });
    });
    el.copyLinkButton.addEventListener("click", copyInviteLink);
    el.copyLinkLargeButton.addEventListener("click", copyInviteLink);
    el.renameButton.addEventListener("click", openRenameDialog);
    el.renameForm.addEventListener("submit", submitRename);
    el.closeRenameButton.addEventListener("click", () => el.renameDialog.close());
    el.rulesButton.addEventListener("click", () => el.rulesDialog.showModal());
    el.mobileRulesButton.addEventListener("click", () => el.rulesDialog.showModal());
    el.closeRulesButton.addEventListener("click", () => el.rulesDialog.close());
    el.mobileOpponentsToggle.addEventListener("click", () =>
      setOpponentDrawerOpen(!state.opponentDrawerOpen)
    );
    el.mobileOpponentsBackdrop.addEventListener("click", () => setOpponentDrawerOpen(false));
    el.mobileOpponentCloseButton.addEventListener("click", () => setOpponentDrawerOpen(false));
    el.mobileToolsButton.addEventListener("click", () => {
      if (!state.mobileToolsOpen) setSocialTab("chat");
      setMobileToolsOpen(!state.mobileToolsOpen);
    });
    el.mobileToolsBackdrop.addEventListener("click", () => setMobileToolsOpen(false));
    el.mobileToolsCloseButton.addEventListener("click", () => setMobileToolsOpen(false));
    el.leaveRoomButton.addEventListener("click", leaveRoom);
    el.mobileLeaveButton.addEventListener("click", leaveRoom);
    el.onlineSoundToggle.addEventListener("click", toggleSoundPreference);
    el.onlineMotionToggle.addEventListener("click", toggleMotionPreference);
    el.equityTab.addEventListener("click", () => setSocialTab("equity"));
    el.chatTab.addEventListener("click", () => setSocialTab("chat"));
    el.chatLocalMuteButton.addEventListener("click", toggleLocalChatMute);
    el.chatForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const text = el.chatInput.value.trim();
      if (!text) {
        return;
      }
      if (sendMessage({ type: "chat:send", kind: "text", text, ...direction() })) {
        replyId = "";
        el.chatInput.value = "";
      }
    });
    bindClub();
    el.hostMuteButton.addEventListener("click", () => {
      const targetId = el.chatModerationTarget.value;
      if (targetId) {
        sendMessage({ type: "host:chat:mute", targetId, muted: true });
      }
    });
    el.hostUnmuteButton.addEventListener("click", () => {
      const targetId = el.chatModerationTarget.value;
      if (targetId) {
        sendMessage({ type: "host:chat:mute", targetId, muted: false });
      }
    });
    el.hostClearChatButton.addEventListener("click", () => {
      if (window.confirm("确认清空房间内的全部聊天记录？")) {
        sendMessage({ type: "host:chat:clear" });
      }
    });
    el.hostToggleChatButton.addEventListener("click", () => {
      sendMessage({
        type: "host:chat:enable",
        enabled: !state.room.chat.enabled,
      });
    });
    el.turnReveal.onclick = () => {
      const game = state.room?.game;
      if (!game || el.turnReveal.hidden || state.pendingAction) return;
      if (sendMessage({type: "look:reveal", handNo: game.handNo, phase: game.phase})) {
        state.pendingAction = true;
        renderActionControls();
      }
    };
    for (const [button, choice] of [
      [el.lookSee, "see"],
      [el.lookBlind, "blind"],
    ]) {
      button.onclick = () => {
        const game = state.room?.game;
        if (
          game?.look?.eligible &&
          !game.look.choice &&
          sendMessage({ type: "look:choose", handNo: game.handNo, phase: game.look.phase, choice })
        )
          el.lookActions.hidden = true;
      };
    }
    el.lobbyStartButton.addEventListener("click", () =>
      sendHostCommand(
        "host:start",
        stakeSettingsFrom(el.lobbyAnteInput, el.lobbyBetCapInput, el.lobbyStartingChipsInput)
      )
    );
    el.saveStakeSettingsButton.addEventListener("click", () =>
      sendHostCommand(
        "host:settings",
        stakeSettingsFrom(el.lobbyAnteInput, el.lobbyBetCapInput, el.lobbyStartingChipsInput)
      )
    );
    byId("endMatch").onclick = () => {
      if (confirm("结束本桌并停止自动回溯？")) sendHostCommand("host:end");
    };
    el.hostPauseButton.addEventListener("click", () => sendHostCommand("host:pause"));
    el.hostResumeButton.addEventListener("click", () => sendHostCommand("host:resume"));
    el.hostStartNowButton.addEventListener("click", () => sendHostCommand("host:start"));
    el.hostRestartButton.addEventListener("click", () =>
      sendHostCommand(
        "host:start",
        stakeSettingsFrom(el.nextAnteInput, el.nextBetCapInput, el.nextStartingChipsInput)
      )
    );
    el.applyNextSettingsButton.addEventListener("click", () =>
      sendHostCommand(
        "host:settings",
        stakeSettingsFrom(el.nextAnteInput, el.nextBetCapInput, el.nextStartingChipsInput)
      )
    );
    el.hostSkipButton.addEventListener("click", () => {
      const actor =
        state.room.game?.actorIndex !== null
          ? state.room.game?.players[state.room.game?.actorIndex]
          : null;
      if (actor && window.confirm(`确认跳过 ${actor.name}？本次操作视为弃牌。`)) {
        sendHostCommand("host:skip", { targetId: actor.id });
      }
    });
    el.hostRemoveButton.addEventListener("click", () => {
      const targetId = selectedHostTarget(el.hostTargetSelect);
      if (targetId && window.confirm("确认让该玩家弃牌并移出座位？")) {
        sendHostCommand("host:remove", { targetId });
      }
    });
    el.hostTransferButton.addEventListener("click", () => {
      const targetId = selectedHostTarget(el.hostTargetSelect);
      if (targetId && window.confirm("确认转让房主？")) {
        sendHostCommand("host:transfer", { targetId });
      }
    });
    el.lobbyRemoveButton.addEventListener("click", () => {
      const targetId = selectedHostTarget(el.lobbyHostTargetSelect);
      if (targetId && window.confirm("确认将该玩家移出座位？")) {
        sendHostCommand("host:remove", { targetId });
      }
    });
    el.transferHostButton.addEventListener("click", () => {
      const targetId = selectedHostTarget(el.lobbyHostTargetSelect);
      if (targetId && window.confirm("确认转让房主？")) {
        sendHostCommand("host:transfer", { targetId });
      }
    });
    el.onlineFoldButton.addEventListener("click", () => sendPlayerAction({ type: "fold" }));
    el.onlineEarlyFoldButton.addEventListener("click", () => {
      if (window.confirm("确定提前弃牌吗？弃牌后不能撤回。")) {
        sendEarlyFold();
      }
    });
    el.onlineGoToActionButton.addEventListener("click", () => {
      el.onlineBettingControls.scrollIntoView({
        behavior: prefsMotion() ? "smooth" : "auto",
        block: "center",
      });
    });
    el.onlineCallButton.addEventListener("click", () => sendPlayerAction({ type: "call" }));
    el.onlineAllInButton.addEventListener("click", () => sendPlayerAction({ type: "all_in" }));
    el.onlineRaiseButton.addEventListener("click", () => {
      commitOnlineRaiseInput();
      sendPlayerAction({
        type: "raise",
        amount: Number(el.onlineRaiseSlider.value),
      });
    });
    el.onlineRaiseSlider.addEventListener("input", updateOnlineRaiseDisplay);
    el.onlineRaiseInput.addEventListener("change", commitOnlineRaiseInput);
    el.onlineRaiseInput.addEventListener("blur", commitOnlineRaiseInput);
    el.onlineRaiseInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        commitOnlineRaiseInput();
      }
    });
    el.onlineQuickRaises.addEventListener("click", (event) => {
      const button = event.target.closest("[data-raise]");
      if (button) {
        setQuickRaise(button.dataset.raise);
      }
    });
    [el.rulesDialog, el.renameDialog].forEach((dialog) => {
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) {
          dialog.close();
        }
      });
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") {
        return;
      }
      if (state.opponentDrawerOpen) {
        setOpponentDrawerOpen(false);
      }
      if (state.mobileToolsOpen) {
        setMobileToolsOpen(false);
      }
    });
    window.addEventListener("resize", scheduleOrientationUpdate);
    window.addEventListener("orientationchange", scheduleOrientationUpdate);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    screen.orientation?.addEventListener?.("change", scheduleOrientationUpdate);
    document.addEventListener("fullscreenchange", scheduleOrientationUpdate);
  }

  function init() {
    cacheElements();
    bindEvents();
    loadPreferences();
    setupMix();
    loadOrientationPreference();
    state.identity = loadIdentityRecord();
    state.identityUnlocked = false;
    const savedAvatar = state.identity?.avatar || loadPreferredAvatar();
    state.draftAvatars.create = savedAvatar;
    state.draftAvatars.join = savedAvatar;
    state.draftAvatars.rename = savedAvatar;
    if (state.identity) {
      el.createName.value = state.identity.name;
      el.joinName.value = state.identity.name;
    }
    applyOnlinePreferences();
    applyOrientationPreference();
    renderAvatarPickers();
    setSocialTab("equity");
    state.hostPortalMode = location.pathname === "/host" || location.pathname === "/host/";
    state.hostToken = loadHostToken();
    if (state.hostPortalMode) {
      const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
      const query = new URLSearchParams(location.search);
      const incomingToken = hash.get("owner") || query.get("owner");
      if (incomingToken) {
        state.hostToken = incomingToken;
        saveHostToken(incomingToken);
        history.replaceState({}, "", "/host");
      }
      verifyHostToken();
    }
    state.pageHidden = document.hidden;
    state.countdownTimer = setInterval(updateCountdown, 1000);
    updateCountdown();
    const code = routeCode();
    if (code) {
      state.roomCode = code;
      if (location.protocol === "file:") {
        showEntry("join", "联机模式需要通过 npm start 启动服务器，不能直接双击本地文件进入房间。");
        el.joinRoomButton.disabled = true;
        return;
      }
      const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
      const fragmentToken = hash.get("owner");
      if (fragmentToken) {
        history.replaceState({}, "", location.pathname);
        restoreFragmentSession(fragmentToken);
        return;
      }
      restoreSession();
      return;
    }
    showEntry("create");
    if (location.protocol === "file:") {
      setEntryError("联机模式需要通过 npm start 启动服务器。");
      el.createRoomButton.disabled = true;
    }
  }

  init();
})();
