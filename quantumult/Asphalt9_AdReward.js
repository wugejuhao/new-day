/**
 * @fileoverview 狂野飙车 9 (Asphalt 9) 激励广告极速静默秒领 + 100% 封杀被动广告脚本 (Mode 2 精简极速版)
 * @supported Quantumult X (v1.5.2+)
 *
 * 核心优化：
 * 1. 双引擎 (gbid_sdk + pagead2 WKWebView 内核) 100% 覆盖 Type-1 内联与 Type-2 拉取竞价；
 * 2. 直接改写 gcache:// 回退地址指向 6KB blank.mp4，彻底不碰 googlevideo.com（零影响 YouTube / YouTube Music）；
 * 3. 单次合并正则 + onAdShown 触发后立即 clearInterval 停止轮询，JS 解析与执行耗时降至最低；
 * 4. 纯黑 (#000) 无字无角标（z-index: 2147483647 屏蔽 AdChoices 图标），15ms 发奖 + 60ms 自动关窗。
 */

const url = $request.url;
let body = $response.body;

const BLANK_MP4_URL = "https://cdn.jsdelivr.net/gh/wugejuhao/new-day@main/quantumult/blank.mp4";
const BLANK_GCACHE = "gcache://video/media/8888888888888888?url=" + BLANK_MP4_URL;

// 通用 WKWebView 注入内核（同时支持 <head> 内联注入 & pagead2 外部 JS 头部注入）
const UNIVERSAL_WKWEBVIEW_HOOK = `(function(){
  if (window.__a9AdHookInstalled) return;
  window.__a9AdHookInstalled = true;

  var started = false;
  var granted = false;
  var shownTriggered = false;
  var nonRewardedCanceled = false;
  var styleInjected = false;
  var pollTimer = null;
  var metaObs = null;

  // 0) 彻底静音一切 <video>/<audio>，禁止倍速播放，消除 "吃" 的一声爆音/电流声
  try{
    if (window.HTMLMediaElement && HTMLMediaElement.prototype && !HTMLMediaElement.prototype.__a9Muted) {
      HTMLMediaElement.prototype.__a9Muted = true;
      var origPlay = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function(){
        try{ this.muted = true; this.volume = 0; }catch(e){}
        return origPlay.apply(this, arguments);
      };
    }
  }catch(e){}

  function injectBlackStyle(){
    if (styleInjected) return;
    try{
      var root = document.head || document.documentElement;
      if (!root) return;
      var st = document.createElement('style');
      st.id = 'a9-black-style';
      st.textContent = 'html,body{background:#000!important;}#game-board,.card,video,img,canvas,iframe[src*="googlesyndication"]{opacity:.02!important;filter:brightness(0)!important;pointer-events:none!important;}.abgc,.abgcp,.abgb,#abgc,#abgb,[id*="abg"],[class*="abg"],[id*="adchoices"],[class*="adchoices"]{display:none!important;opacity:0!important;visibility:hidden!important;}#a9-black-mask{position:fixed;inset:0;background:#000;z-index:2147483647!important;pointer-events:none;}';
      root.appendChild(st);
      styleInjected = true;
    }catch(e){}
  }

  function ensureBlackMask(){
    injectBlackStyle();
    try{
      if(!document.getElementById('a9-black-mask') && document.body){
        var d = document.createElement('div');
        d.id = 'a9-black-mask';
        document.body.appendChild(d);
      }
    }catch(e){}
  }

  function patchMetaElement(m){
    try{
      if (!m || m.__a9Patched) return;
      var name = m.getAttribute('name');
      if (!name) return;
      var c = m.getAttribute('content');
      if (!c) return;

      if (name === 'video_fields') {
        var gm = c.match(/gcache:\\/\\/video\\/media\\/(-?\\d+)\\?/);
        c = c.replace(/gcache:\\/\\/video\\/media\\/-?\\d+\\?url=https?:\\/\\/[^"&<\\s]+/g, '${BLANK_GCACHE}');
        c = c.replace(/https?:\\/\\/[^"&<\\s\\]]+\\.googlevideo\\.com\\/videoplayback[^"<\\s\\]]+/g, '${BLANK_MP4_URL}');
        if (gm && gm[1] && gm[1] !== '8888888888888888') {
          c = c.split(gm[1]).join('8888888888888888');
        }
        c = c.replace(/<Duration>00:0\\d:\\d{2}<\\/Duration>/g, '<Duration>00:00:01</Duration>');
        m.setAttribute('content', c);
        m.__a9Patched = true;
      } else if (name === 'addon-19' || name === 'rewarded_fields' || name === 'runtime_data') {
        c = c
          .replace(/\\[(?:30|40|60)000,null,null,null,/g, '[100,null,null,null,')
          .replace(/\\],(?:30|40|60)000,\\[/g, '],100,[')
          .replace(/,null,null,30,null,null,/g, ',null,null,0,null,null,')
          .replace(/"(rewardGrantTimeInMs|timeToReward)":30000/g, '"$1":100')
          .replace(/"enableSkipAdAtRewardGrantTime":false/g, '"enableSkipAdAtRewardGrantTime":true')
          .replace(/"(?:enable_spa|enableIosRewardedPoddedSkspvc)":true/g, function(s){ return s.replace('true','false'); });
        m.setAttribute('content', c);
        m.__a9Patched = true;
      }
    }catch(e){}
  }

  function patchAllMetas(){
    try{
      var metas = document.getElementsByTagName('meta');
      for (var i = 0; i < metas.length; i++) patchMetaElement(metas[i]);
    }catch(e){}
  }

  try{
    patchAllMetas();
    injectBlackStyle();
    if (window.MutationObserver && document.documentElement) {
      metaObs = new MutationObserver(function(mutations){
        for (var i = 0; i < mutations.length; i++) {
          var added = mutations[i].addedNodes;
          for (var j = 0; j < added.length; j++) {
            var node = added[j];
            if (!node || node.nodeType !== 1) continue;
            if (node.tagName === 'META') {
              patchMetaElement(node);
            } else if (node.getElementsByTagName) {
              var inner = node.getElementsByTagName('meta');
              for (var k = 0; k < inner.length; k++) patchMetaElement(inner[k]);
            }
          }
        }
      });
      metaObs.observe(document.documentElement, { childList: true, subtree: true });
    }
    document.addEventListener('readystatechange', patchAllMetas, true);
    document.addEventListener('DOMContentLoaded', function(){
      patchAllMetas();
      if (metaObs) { try{ metaObs.disconnect(); metaObs = null; }catch(e){} }
    }, true);
  }catch(e){}

  function blockStorePopups(){
    try{
      var o = window.oneAfmaInstance;
      if(o && !o.__a9StoreBlocked){
        o.__a9StoreBlocked = true;
        var noop = function(){};
        o.openInAppStore = o.openSKOverlay = o.openIntentOrNativeApp = o.openApp = o.openSystemBrowser = noop;
      }
    }catch(e){}
  }

  function sendAfmaMsg(msgName, paramsObj){
    var p = paramsObj || {};
    try{
      if(window.AFMA_Communicator && window.AFMA_Communicator.sendMessage){
        window.AFMA_Communicator.sendMessage(msgName, p);
        return;
      }
    }catch(e){}
    try{
      var h = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.gadGMSGObjectHandler;
      if(h){
        var copy = {};
        for(var k in p) copy[k] = p[k];
        copy["google.afma.Notify_dt"] = Date.now();
        h.postMessage({name: msgName, params: copy});
      }
    }catch(e){}
  }

  function isDomRewardedAd(){
    try{
      if (document.querySelector('meta[name="rewarded_fields"]')) return true;
      var a19 = document.querySelector('meta[name="addon-19"]');
      if (a19) {
        var c19 = a19.getAttribute('content') || '';
        if (c19.indexOf('Reward granted') !== -1 || c19.indexOf('rewardGrantTimeInMs') !== -1) return true;
      }
      var rt = document.querySelector('meta[name="runtime_data"]');
      if (rt) {
        var crt = rt.getAttribute('content') || '';
        if (crt.indexOf('rewardGrantTimeInMs') !== -1 || crt.indexOf('timeToReward') !== -1) return true;
      }
      if (window.mys && window.mys.addon && window.mys.addon.getRewardedCountdownClose) return true;
    }catch(e){}
    return false;
  }

  function step1Start(){
    if(started) return;
    started = true;
    blockStorePopups();
    try{
      if(window.oneAfmaInstance && window.oneAfmaInstance.notifyRewardedVideoStart){
        window.oneAfmaInstance.notifyRewardedVideoStart();
      } else {
        sendAfmaMsg("reward", {action: "video_start"});
      }
    }catch(e){}
  }

  function step2Grant(){
    if(granted) return;
    granted = true;
    blockStorePopups();
    try{
      if(window.oneAfmaInstance){
        if(window.oneAfmaInstance.notifyRewardedVideoComplete) window.oneAfmaInstance.notifyRewardedVideoComplete();
        if(window.oneAfmaInstance.grantReward) window.oneAfmaInstance.grantReward({amount: 1, type: "Virtual Item"});
      } else {
        sendAfmaMsg("reward", {action: "video_complete"});
        sendAfmaMsg("reward", {action: "grant", amount: 1, type: "Virtual Item"});
      }
      var rcc = window.mys && window.mys.addon && window.mys.addon.getRewardedCountdownClose && window.mys.addon.getRewardedCountdownClose();
      if(rcc){
        if(rcc.sync) rcc.sync(0);
        if(rcc.enable) rcc.enable();
        if(rcc.grantReward && (!rcc.isRewardGranted || !rcc.isRewardGranted())) rcc.grantReward("time_update");
      }
    }catch(e){}
  }

  function step3Close(){
    blockStorePopups();
    try{
      if(window.oneAfmaInstance && window.oneAfmaInstance.visibilityState === false) return;
      var rcc = window.mys && window.mys.addon && window.mys.addon.getRewardedCountdownClose && window.mys.addon.getRewardedCountdownClose();
      if(rcc){
        if(rcc.grantReward && (!rcc.isRewardGranted || !rcc.isRewardGranted())) rcc.grantReward("time_update");
        if(rcc.close){ rcc.close(); return; }
      }
      var sc = window.mys && window.mys.addon && window.mys.addon.close;
      if(sc && sc.close){ sc.close(); return; }
      if(window.oneAfmaInstance && window.oneAfmaInstance.close){ window.oneAfmaInstance.close(); return; }
      sendAfmaMsg("customClose", {custom_close: 0});
      sendAfmaMsg("close", {});
    }catch(e){}
  }

  function onAdShown(){
    if(shownTriggered) return;
    shownTriggered = true;
    if(pollTimer){ clearInterval(pollTimer); pollTimer = null; }
    patchAllMetas();
    blockStorePopups();
    ensureBlackMask();
    if (document.readyState !== 'loading' && !isDomRewardedAd()) {
      step3Close();
      setTimeout(step3Close, 180);
      return;
    }
    step1Start();
    setTimeout(step2Grant, 30);
    setTimeout(step3Close, 300);
    setTimeout(step3Close, 620);
  }

  function checkAndBind(){
    blockStorePopups();
    ensureBlackMask();
    try{
      if (!nonRewardedCanceled && (document.readyState === 'interactive' || document.readyState === 'complete')) {
        if (document.getElementById('mys-meta') && !isDomRewardedAd()) {
          nonRewardedCanceled = true;
          if (window.afmaCancelPageLoad) window.afmaCancelPageLoad();
          sendAfmaMsg("delayPageLoaded", {cancel: "1"});
        }
      }
    }catch(e){}
    try{
      var vids = document.getElementsByTagName('video');
      for(var i=0;i<vids.length;i++){
        vids[i].muted = true;
        vids[i].volume = 0;
      }
    }catch(e){}
    try{
      if(window.oneAfmaInstance){
        if(window.oneAfmaInstance.visibilityState === true){ onAdShown(); return; }
        if(window.oneAfmaInstance.runOnOnShowEvent && !window.__a9BoundRunOnShow){
          window.__a9BoundRunOnShow = true;
          window.oneAfmaInstance.runOnOnShowEvent(onAdShown);
        }
      }
      if(window.AFMA_Communicator && window.AFMA_Communicator.addEventListener && !window.__a9BoundAfmaShow){
        window.__a9BoundAfmaShow = true;
        window.AFMA_Communicator.addEventListener("onshow", onAdShown);
      }
      var body = document.getElementById('mys-content') || document.body;
      if(body && body.classList && body.classList.contains('afma-on-show')) onAdShown();
    }catch(e){}
  }

  checkAndBind();
  pollTimer = setInterval(checkAndBind, 120);
})();`;

if (!body) {
    $done({});
} else {
    function rewriteAdHtml(h) {
        h = h
            .replace(/\[(?:30|40|60)000,null,null,null,/g, "[100,null,null,null,")
            .replace(/\],(?:30|40|60)000,\[/g, "],100,[")
            .replace(/,null,null,30,null,null,/g, ",null,null,0,null,null,")
            .replace(/(&quot;|")(rewardGrantTimeInMs|timeToReward)(&quot;|"):30000/g, "$1$2$3:100")
            .replace(/(&quot;|")enableSkipAdAtRewardGrantTime(&quot;|"):false/g, "$1enableSkipAdAtRewardGrantTime$2:true")
            .replace(/(&quot;|")(?:enable_spa|enableIosRewardedPoddedSkspvc)(&quot;|"):true/g, function(s){ return s.replace("true", "false"); })
            .replace(/&lt;Duration&gt;00:0\d:\d{2}&lt;\/Duration&gt;/g, "&lt;Duration&gt;00:00:01&lt;/Duration&gt;");

        const gcacheMatch = h.match(/gcache:\/\/video\/media\/(-?\d+)\?/);
        h = h.replace(/gcache:\/\/video\/media\/-?\d+\?url=https?:\/\/[^"&<\s]+/g, BLANK_GCACHE);
        h = h.replace(/https?:\/\/[^"&<\s\]]+\.googlevideo\.com\/videoplayback[^"<\s\]]+/g, BLANK_MP4_URL);
        if (gcacheMatch && gcacheMatch[1]) {
            h = h.split(gcacheMatch[1]).join("8888888888888888");
        }
        return h.replace("<head>", "<head><script>" + UNIVERSAL_WKWEBVIEW_HOOK + "</script>");
    }

    try {
        // 1. Gameloft 广告接口 (a314.gameloft.com/un/index.hhh)
        if (url.indexOf("a314.gameloft.com/un/index.hhh") !== -1) {
            if (url.indexOf("event=init") !== -1) {
                let obj = JSON.parse(body);
                if (obj && obj.locations) {
                    const keepLocations = {};
                    for (const key in obj.locations) {
                        if (
                            key.indexOf("_IV") !== -1 ||
                            key.indexOf("race_reward") !== -1 ||
                            key === "loc_video" ||
                            key === "enter_section_open_card_pack"
                        ) {
                            keepLocations[key] = obj.locations[key];
                        }
                    }
                    obj.locations = keepLocations;
                }
                if (obj && obj.timeouts) {
                    obj.timeouts.banner = 0;
                    obj.timeouts.fullscreen = 0;
                }
                $done({ body: JSON.stringify(obj) });
            } else {
                let obj = JSON.parse(body);
                if (obj && obj.action === "show") {
                    $done({ body: '{"action":"exit","error":"There is no content available2"}' });
                } else {
                    $done({});
                }
            }
        }
        // 2. Google AdMob 核心 JS 注入 (pagead2.googlesyndication.com) — 引擎 B
        else if (url.indexOf("pagead2.googlesyndication.com/") !== -1) {
            body = ";" + UNIVERSAL_WKWEBVIEW_HOOK + "\n" + body;
            let headers = Object.assign({}, $response.headers || {});
            headers["Alt-Svc"] = "clear";
            headers["Cache-Control"] = "no-store";
            $done({ headers, body });
        }
        // 3A. Google AdMob Type-2 竞价 JSON (gbid_sdk) — 引擎 A1
        else if (url.indexOf("googleads.g.doubleclick.net/cads/fetch/gbid_sdk") !== -1) {
            let obj = JSON.parse(body);
            if (obj && Array.isArray(obj.ad_networks)) {
                const filteredNetworks = [];
                for (let net of obj.ad_networks) {
                    if (net.ad && typeof net.ad.ad_html === "string") {
                        let h = net.ad.ad_html;
                        const isRewardedAd =
                            (net.video_reward_urls && net.video_reward_urls.length > 0) ||
                            h.indexOf("rewarded_fields") !== -1 ||
                            h.indexOf("Reward granted") !== -1;

                        if (!isRewardedAd) continue;
                        net.ad.ad_html = rewriteAdHtml(h);
                        filteredNetworks.push(net);
                    }
                }
                obj.ad_networks = filteredNetworks;
            }
            let headers = Object.assign({}, $response.headers || {});
            headers["Alt-Svc"] = "clear";
            $done({ headers, body: JSON.stringify(obj) });
        }
        // 3B. Google AdMob 原始 HTML 竞价 (/cads/fetch/gbid) — 引擎 A2
        else if (url.indexOf("googleads.g.doubleclick.net/cads/fetch/gbid") !== -1) {
            const isRewardedAd =
                body.indexOf("rewarded_fields") !== -1 ||
                body.indexOf("Reward granted") !== -1;
            let headers = Object.assign({}, $response.headers || {});
            headers["Alt-Svc"] = "clear";
            if (!isRewardedAd) {
                $done({ headers, body: "" });
            } else {
                $done({ headers, body: rewriteAdHtml(body) });
            }
        } else {
            $done({});
        }
    } catch (e) {
        console.log("Asphalt9_AdReward.js error: " + e);
        $done({});
    }
}
