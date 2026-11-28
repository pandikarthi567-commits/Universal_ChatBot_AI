export function mountAuthAnimation(THREE, appEl, onReveal) {
 const bubbleZoneEl=appEl.querySelector(".bubble-zone"),sceneEl=appEl.querySelector(".scene"),canvasEl=appEl.querySelector("canvas"),fallbackEl=appEl.querySelector(".webgl-fallback");
 let stopped=false,frame=0,disposeStage=()=>{},removePointer=()=>{};
  var BUBBLE_TEXTS = [
    'Hello! 👋',
    'How can I help you?',
    'Ask me anything!',
    "I'm here to assist you.",
    'Instant AI Support'
  ];
  var bubbles = [].slice.call(appEl.querySelectorAll('.b'));
  var BUBBLE_START_MS = 7300, BUBBLE_STEP_MS = 1000, BUBBLE_DOTS_MS = 250, BUBBLE_TYPE_MS = 650;
  var bubbleTimers = [];
  var splitTimer = null;
  var startTimeMs = performance.now();

  function after(ms, fn){
    bubbleTimers.push(setTimeout(fn, ms));
  }

  function resetBubbles(){
    for(var i = 0; i < bubbleTimers.length; i++){ clearTimeout(bubbleTimers[i]); }
    bubbleTimers = [];
    for(var j = 0; j < bubbles.length; j++){
      bubbles[j].classList.remove('show');
      bubbles[j].querySelector('.ty').textContent = '';
      bubbles[j].querySelector('.dots').hidden = true;
    }
  }

  function typeBubble(index){
    var b = bubbles[index],
        ty = b.querySelector('.ty'),
        dots = b.querySelector('.dots'),
        chars = Array.from(BUBBLE_TEXTS[index]),
        n = 0;
    b.classList.add('show');
    dots.hidden = false;
    var perChar = BUBBLE_TYPE_MS / chars.length;   // equal typing time for every bubble
    after(BUBBLE_DOTS_MS, function step(){
      dots.hidden = true;
      n++;
      ty.textContent = chars.slice(0, n).join('');
      if(n < chars.length){ after(perChar, step); }
    });
  }

  function startTimeline(){
    clearTimeout(splitTimer);
    resetBubbles();
    appEl.classList.remove('split', 'play');
    void appEl.offsetWidth;
    appEl.classList.add('play');
    startTimeMs = performance.now();

    // At 3.0s, reveal the frosted-glass login overlay while 3D animation continues seamlessly
    splitTimer = setTimeout(function(){
      appEl.classList.add('split');
      onReveal();
    }, 3000);

    // 5 live-typed chat bubbles: 7.3s, 8.25s, 9.2s, 10.15s, 11.1s
    for(var k = 0; k < bubbles.length; k++){
      (function(idx){
        after(BUBBLE_START_MS + idx * BUBBLE_STEP_MS, function(){ typeBubble(idx); });
      })(k);
    }
  }



  /* ==========================================================================
     3. MATH, EASING & CANVAS DRAWING UTILITIES
     ========================================================================== */
  function clamp01(v){ return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function lerp(a, b, t){ return a + (b - a) * t; }
  function smoothstep(e0, e1, x){
    var t = clamp01((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  }
  function easeOutCubic(t){
    var c = 1 - clamp01(t);
    return 1 - c * c * c;
  }
  function easeInOutCubic(t){
    var c = clamp01(t);
    return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
  }
  function easeOutBack(t){
    var c1 = 1.28, c3 = c1 + 1, x = clamp01(t);
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }

  function drawRoundRect(ctx, x, y, w, h, r){
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /* ==========================================================================
     4. PROCEDURAL TEXTURES (DYNAMIC PHONE UI, PORTAL, SHADOW & STUDIO ENV)
     ========================================================================== */
  function createDynamicPhoneScreen(){
    var W = 540, H = 1140;
    var c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    var ctx = c.getContext('2d');

    var tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 8;
    // Non-power-of-two canvas: no mipmaps, so the screen never flickers or turns dark
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;

    var PHASES = [
      {
        headline: 'Universal AI Chatbot ✨',
        sub: 'Your intelligent AI workspace',
        card1Tag: 'UNIVERSAL AI CHATBOT',
        card1Text: 'Ready to organize your tasks & ideas.',
        card2Text: 'Plan my week & top priorities'
      },
      {
        headline: 'Plan your week smarter...',
        sub: 'Auto-scheduled focus blocks & briefs',
        card1Tag: 'SCHEDULE',
        card1Text: '3 deep-work blocks added for Monday.',
        card2Text: 'Sync with my calendar'
      },
      {
        headline: 'Instant answers, anytime.',
        sub: 'Fast, private & always available',
        card1Tag: 'INSIGHTS',
        card1Text: 'Q3 summary & key metrics are ready.',
        card2Text: 'Share brief with the team'
      },
      {
        headline: 'Sign in to get started →',
        sub: 'Continue right where you left off',
        card1Tag: 'SYNCED',
        card1Text: 'Your assistant is online and waiting.',
        card2Text: 'Launch Universal AI Chatbot'
      }
    ];
    var PHASE_DURATION = 4.2;
    var isStaticDrawn = false;
    var lastDrawMs = 0;

    function drawBaseScreen(){
      // Signature Universal AI Chatbot coral-to-purple gradient backdrop
      var grad = ctx.createLinearGradient(0, 0, W * 0.9, H);
      grad.addColorStop(0.0, '#F5B69E');
      grad.addColorStop(0.46, '#E9E8F8');
      grad.addColorStop(1.0, '#8DB9F0');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Subtle glossy highlight radial
      var sheen = ctx.createRadialGradient(420, 190, 20, 420, 190, 420);
      sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, W, H);

      // Status bar
      ctx.fillStyle = '#182645';
      ctx.font = '600 24px Inter, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('9:41', 46, 56);
      ctx.textAlign = 'right';
      ctx.fillText('5G', W - 46, 56);
    }

    function drawInitialChat(alpha){
      if(alpha <= 0.005){ return; }
      ctx.save();
      ctx.globalAlpha = alpha;

      // Incoming chatbot greeting bubble
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      drawRoundRect(ctx, 32, 740, 392, 118, 30);
      ctx.fill();
      ctx.fillStyle = '#182645';
      ctx.font = '500 24px Inter, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText("Hi! I'm your Universal AI", 58, 792);
      ctx.fillText('Chatbot. How can I help?', 58, 828);

      // User reply bubble
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      drawRoundRect(ctx, 250, 882, 258, 72, 28);
      ctx.fill();
      ctx.fillStyle = '#182645';
      ctx.fillText('Plan my week', 284, 926);

      // Bottom pill input bar
      ctx.fillStyle = 'rgba(10,12,40,0.40)';
      drawRoundRect(ctx, 32, 984, W - 64, 86, 43);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.font = '500 23px Inter, -apple-system, sans-serif';
      ctx.fillText('Ask Universal AI Chatbot', 66, 1035);

      // Circular send button
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(W - 76, 1027, 30, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#315b91';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(W - 88, 1027);
      ctx.lineTo(W - 64, 1027);
      ctx.moveTo(W - 73, 1017);
      ctx.lineTo(W - 63, 1027);
      ctx.lineTo(W - 73, 1037);
      ctx.stroke();

      ctx.restore();
    }

    function drawAnimatedShowcase(t, masterFade){
      if(masterFade <= 0.005){ return; }
      var elapsed = Math.max(0, t - 14.5);
      var phaseIdx = Math.floor(elapsed / PHASE_DURATION) % PHASES.length;
      var phaseTime = elapsed % PHASE_DURATION;
      var phase = PHASES[phaseIdx];

      var phaseIn = smoothstep(0.0, 0.45, phaseTime);
      var phaseOut = 1.0 - smoothstep(PHASE_DURATION - 0.45, PHASE_DURATION, phaseTime);
      var phaseAlpha = clamp01(phaseIn * phaseOut) * masterFade;

      ctx.save();
      ctx.globalAlpha = masterFade;

      // Dark translucent glass wash so glowing text pops cleanly
      var wash = ctx.createLinearGradient(0, 100, 0, H);
      wash.addColorStop(0.0, 'rgba(6,16,28,0.52)');
      wash.addColorStop(0.55, 'rgba(8,22,36,0.68)');
      wash.addColorStop(1.0, 'rgba(5,14,24,0.82)');
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, W, H);

      // Pulsing Universal AI emblem/orb
      var orbX = W / 2, orbY = 232;
      var pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.2);

      var halo = ctx.createRadialGradient(orbX, orbY, 12, orbX, orbY, 92 + pulse * 16);
      halo.addColorStop(0.0, 'rgba(72,248,242,0.55)');
      halo.addColorStop(0.5, 'rgba(26,195,212,0.22)');
      halo.addColorStop(1.0, 'rgba(20,160,200,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(orbX, orbY, 110, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(130,255,248,' + (0.35 + pulse * 0.28).toFixed(3) + ')';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(orbX, orbY, 54 + pulse * 6, 0, Math.PI * 2);
      ctx.stroke();

      var orbGrad = ctx.createLinearGradient(orbX - 40, orbY - 40, orbX + 40, orbY + 40);
      orbGrad.addColorStop(0.0, '#F5B69E');
      orbGrad.addColorStop(0.52, '#E9E8F8');
      orbGrad.addColorStop(1.0, '#8DB9F0');
      ctx.fillStyle = orbGrad;
      ctx.beginPath();
      ctx.arc(orbX, orbY, 42, 0, Math.PI * 2);
      ctx.fill();

      // Chat mark inside orb
      ctx.fillStyle = '#ffffff';
      drawRoundRect(ctx, orbX - 18, orbY - 14, 36, 24, 9);
      ctx.fill();
      var blink = (elapsed % 3.5) > 3.34 ? 0.18 : 1.0;
      ctx.fillStyle = '#182645';
      ctx.beginPath();
      ctx.ellipse(orbX - 7, orbY - 2, 3.0, 4.0 * blink, 0, 0, Math.PI * 2);
      ctx.ellipse(orbX + 7, orbY - 2, 3.0, 4.0 * blink, 0, 0, Math.PI * 2);
      ctx.fill();

      // Glowing typewriter headline + blinking cyan cursor
      ctx.save();
      ctx.globalAlpha = phaseAlpha;
      var chars = Array.from(phase.headline);
      var typeProg = clamp01((phaseTime - 0.12) / 1.45);
      var visibleChars = Math.max(1, Math.floor(typeProg * chars.length));
      var typed = chars.slice(0, visibleChars).join('');

      ctx.font = '700 34px "Plus Jakarta Sans", Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.shadowColor = 'rgba(72,246,240,0.55)';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(typed, W / 2, 356);

      if(Math.sin(elapsed * 9.5) > -0.15){
        var tw = ctx.measureText(typed).width;
        ctx.fillStyle = '#c8dcf7';
        ctx.shadowColor = '#8DB9F0';
        ctx.shadowBlur = 12;
        drawRoundRect(ctx, W / 2 + tw / 2 + 6, 326, 4.5, 34, 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;

      // Subtitle
      var subAlpha = smoothstep(0.35, 0.85, phaseTime);
      ctx.globalAlpha = phaseAlpha * subAlpha;
      ctx.font = '500 20px Inter, sans-serif';
      ctx.fillStyle = 'rgba(204,248,246,0.88)';
      ctx.fillText(phase.sub, W / 2, 404);
      ctx.restore();

      // Animated audio wave visualizer
      var waveBars = 15;
      var waveGap = 14;
      var waveStartX = W / 2 - ((waveBars - 1) * waveGap) / 2;
      var waveY = 474;
      for(var wb = 0; wb < waveBars; wb++){
        var dist = 1 - Math.abs(wb - (waveBars - 1) / 2) / ((waveBars - 1) / 2);
        var h = 10 + (0.25 + 0.75 * dist) * (0.5 + 0.5 * Math.sin(elapsed * 6.5 + wb * 0.65)) * 42;
        ctx.fillStyle = wb % 2 === 0 ? 'rgba(72,247,239,0.9)' : 'rgba(255,140,105,0.85)';
        drawRoundRect(ctx, waveStartX + wb * waveGap - 3, waveY - h / 2, 6, h, 3);
        ctx.fill();
      }

      // Phase progress bar
      var barW = 260, barX = (W - barW) / 2, barY = 532;
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      drawRoundRect(ctx, barX, barY, barW, 6, 3);
      ctx.fill();
      var progGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      progGrad.addColorStop(0, '#8DB9F0');
      progGrad.addColorStop(1, '#F5B69E');
      ctx.fillStyle = progGrad;
      drawRoundRect(ctx, barX, barY, Math.max(8, barW * clamp01(phaseTime / PHASE_DURATION)), 6, 3);
      ctx.fill();

      // Fade-up glassmorphic chat preview cards
      var c1In = easeOutCubic(clamp01((phaseTime - 0.25) / 0.65));
      var c1Alpha = clamp01(c1In * phaseOut) * masterFade;
      if(c1Alpha > 0.01){
        ctx.save();
        ctx.globalAlpha = c1Alpha;
        var y1 = 590 + (1 - c1In) * 28;
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        drawRoundRect(ctx, 36, y1, W - 72, 134, 26);
        ctx.fill();
        ctx.strokeStyle = 'rgba(110,248,242,0.28)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#c8dcf7';
        ctx.font = '700 14px "Plus Jakarta Sans", Inter, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(phase.card1Tag, 62, y1 + 38);

        ctx.fillStyle = '#ffffff';
        ctx.font = '500 22px Inter, sans-serif';
        ctx.fillText(phase.card1Text, 62, y1 + 84);
        ctx.restore();
      }

      var c2In = easeOutCubic(clamp01((phaseTime - 0.65) / 0.65));
      var c2Alpha = clamp01(c2In * phaseOut) * masterFade;
      if(c2Alpha > 0.01){
        ctx.save();
        ctx.globalAlpha = c2Alpha;
        var y2 = 748 + (1 - c2In) * 28;
        var pillGrad = ctx.createLinearGradient(110, y2, W - 36, y2 + 84);
        pillGrad.addColorStop(0, 'rgba(49,91,145,0.85)');
        pillGrad.addColorStop(1, 'rgba(24,38,69,0.88)');
        ctx.fillStyle = pillGrad;
        drawRoundRect(ctx, 110, y2, W - 146, 84, 26);
        ctx.fill();
        ctx.strokeStyle = 'rgba(180,250,255,0.32)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '600 21px Inter, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(phase.card2Text, 138, y2 + 50);
        ctx.restore();
      }

      // Bottom pill composer
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      drawRoundRect(ctx, 32, 984, W - 64, 86, 43);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = 'rgba(230,248,250,0.82)';
      ctx.font = '500 22px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Ask Universal AI Chatbot...', 66, 1035);

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(W - 76, 1027, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#315b91';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(W - 88, 1027);
      ctx.lineTo(W - 64, 1027);
      ctx.moveTo(W - 73, 1017);
      ctx.lineTo(W - 63, 1027);
      ctx.lineTo(W - 73, 1037);
      ctx.stroke();

      ctx.restore();
    }

    function renderFrame(t){
      ctx.clearRect(0, 0, W, H);
      drawBaseScreen();
      if(t < 14.5){
        drawInitialChat(1);
        isStaticDrawn = true;
      } else {
        var fade = smoothstep(14.5, 15.3, t);
        drawInitialChat(1 - fade);
        drawAnimatedShowcase(t, fade);
        isStaticDrawn = false;
      }
      tex.needsUpdate = true;
    }

    renderFrame(0);

    return {
      texture: tex,
      update: function(t, now){
        if(t < 14.5){
          if(!isStaticDrawn){
            renderFrame(0);
          }
          return;
        }
        if(now - lastDrawMs >= 33){
          lastDrawMs = now;
          renderFrame(t);
        }
      }
    };
  }

  function createRadialGlowTexture(inner, mid, outer){
    var c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(128, 128, 2, 128, 128, 126);
    g.addColorStop(0, inner);
    g.addColorStop(0.35, mid);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    var tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createPortalVortexTexture(){
    var c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    var ctx = c.getContext('2d');
    var cx = 256, cy = 256;

    var core = ctx.createRadialGradient(cx, cy, 8, cx, cy, 240);
    core.addColorStop(0.0, 'rgba(232,255,255,0.96)');
    core.addColorStop(0.28, 'rgba(70,242,255,0.85)');
    core.addColorStop(0.58, 'rgba(18,175,215,0.45)');
    core.addColorStop(0.82, 'rgba(12,110,160,0.12)');
    core.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, 512, 512);

    ctx.save();
    ctx.translate(cx, cy);
    for(var i = 0; i < 16; i++){
      ctx.rotate((Math.PI * 2) / 16);
      ctx.beginPath();
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(200,255,255,0.52)' : 'rgba(53,230,255,0.38)';
      ctx.lineWidth = i % 2 === 0 ? 5 : 3;
      ctx.arc(28, 0, 110 + (i % 3) * 24, 0.1, 1.35);
      ctx.stroke();
    }
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, 198, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(160,255,252,0.75)';
    ctx.lineWidth = 6;
    ctx.shadowColor = '#8DB9F0';
    ctx.shadowBlur = 18;
    ctx.stroke();

    var tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createShadowTexture(){
    var c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(128, 128, 8, 128, 128, 122);
    g.addColorStop(0, 'rgba(1,8,14,0.68)');
    g.addColorStop(0.55, 'rgba(1,8,14,0.28)');
    g.addColorStop(1, 'rgba(1,8,14,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }

  function createGlassSweepTexture(){
    var c = document.createElement('canvas');
    c.width = 256;
    c.height = 512;
    var ctx = c.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, 256, 180);
    g.addColorStop(0.0, 'rgba(255,255,255,0)');
    g.addColorStop(0.42, 'rgba(255,255,255,0)');
    g.addColorStop(0.50, 'rgba(220,250,255,0.22)');
    g.addColorStop(0.58, 'rgba(255,255,255,0)');
    g.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 512);
    var tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // Procedural 2D Canvas Equirectangular Studio Reflection Map converted via PMREMGenerator
  function createStudioEnvironment(renderer){
    try {
      var c = document.createElement('canvas');
      c.width = 512;
      c.height = 256;
      var ctx = c.getContext('2d');

      // Deep studio base gradient
      var bg = ctx.createLinearGradient(0, 0, 0, 256);
      bg.addColorStop(0.0, '#0c2434');
      bg.addColorStop(0.5, '#051520');
      bg.addColorStop(1.0, '#072c35');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 256);

      // Overhead softbox reflection strip
      var topBox = ctx.createRadialGradient(256, 36, 10, 256, 36, 170);
      topBox.addColorStop(0, 'rgba(255,255,255,0.95)');
      topBox.addColorStop(0.45, 'rgba(215,248,255,0.45)');
      topBox.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = topBox;
      ctx.fillRect(0, 0, 512, 130);

      // Left cyan vertical softbox
      var leftBox = ctx.createLinearGradient(70, 0, 155, 0);
      leftBox.addColorStop(0, 'rgba(90,242,255,0)');
      leftBox.addColorStop(0.5, 'rgba(145,250,255,0.85)');
      leftBox.addColorStop(1, 'rgba(90,242,255,0)');
      ctx.fillStyle = leftBox;
      ctx.fillRect(70, 42, 85, 165);

      // Right warm coral-white rim softbox
      var rightBox = ctx.createLinearGradient(355, 0, 440, 0);
      rightBox.addColorStop(0, 'rgba(255,165,135,0)');
      rightBox.addColorStop(0.5, 'rgba(255,190,165,0.75)');
      rightBox.addColorStop(1, 'rgba(255,165,135,0)');
      ctx.fillStyle = rightBox;
      ctx.fillRect(355, 48, 85, 155);

      // Crisp specular highlight bar
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(195, 68, 122, 14);

      var eqTex = new THREE.CanvasTexture(c);
      eqTex.mapping = THREE.EquirectangularReflectionMapping;
      eqTex.encoding = THREE.sRGBEncoding;

      var pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      var rt = pmrem.fromEquirectangular(eqTex);
      eqTex.dispose();
      pmrem.dispose();
      return rt.texture;
    } catch(err){
      return null;
    }
  }

  /* ==========================================================================
     5. GEOMETRY HELPERS (STRICTLY THREE.JS r128 COMPATIBLE)
     ========================================================================== */
  function createRoundedRectShape(width, height, radius){
    var shape = new THREE.Shape();
    var x = -width / 2, y = -height / 2;
    shape.moveTo(x + radius, y);
    shape.lineTo(x + width - radius, y);
    shape.quadraticCurveTo(x + width, y, x + width, y + radius);
    shape.lineTo(x + width, y + height - radius);
    shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    shape.lineTo(x + radius, y + height);
    shape.quadraticCurveTo(x, y + height, x, y + height - radius);
    shape.lineTo(x, y + radius);
    shape.quadraticCurveTo(x, y, x + radius, y);
    return shape;
  }

  function createCapsule(radius, length, mat){
    var g = new THREE.Group();
    var cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 16), mat);
    var top = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 12), mat);
    top.position.y = length / 2;
    var bot = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 12), mat);
    bot.position.y = -length / 2;
    g.add(cyl, top, bot);
    return g;
  }

  /* ==========================================================================
     6. MAIN 3D STAGE INITIALIZATION
     ========================================================================== */
  var stageInitialized = false;

  function init3DStage(){
    if(stageInitialized){ return; }
    if(!THREE){
      fallbackEl.hidden = false;
      startTimeline();
      return;
    }
    stageInitialized = true;

    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvasEl,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
      });
    } catch(err){
      fallbackEl.hidden = false;
      startTimeline();
      return;
    }

    var initW = Math.max(window.innerWidth || 0, 320);
    var initH = Math.max(window.innerHeight || 0, 320);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initW, initH, false);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;

    const scene = new THREE.Scene();
    disposeStage = () => { const resources = new Set(); scene.traverse(o => { if(o.geometry) resources.add(o.geometry); for(const m of [].concat(o.material || [])){ for(const v of Object.values(m)) if(v && v.isTexture) resources.add(v); resources.add(m); } }); if(scene.environment) resources.add(scene.environment); resources.forEach(r=>r.dispose?.()); renderer.dispose(); renderer.forceContextLoss(); };
    var envMap = createStudioEnvironment(renderer);
    if(envMap){
      scene.environment = envMap;
    }

    var camera = new THREE.PerspectiveCamera(34, initW / initH, 0.5, 100);
    camera.position.set(0, 0.3, 10.2);

    /* ---------- Rich Studio Lighting Rig ---------- */
    var hemiLight = new THREE.HemisphereLight(0xbbeeff, 0x182645, 0.72);
    scene.add(hemiLight);

    var keyLight = new THREE.DirectionalLight(0xffffff, 1.55);
    keyLight.position.set(-4.5, 6.5, 7.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 22;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    var cyanRimLight = new THREE.PointLight(0x8db9f0, 2.2, 22);
    cyanRimLight.position.set(5.4, 2.6, -4.2);
    scene.add(cyanRimLight);

    var coralRimLight = new THREE.PointLight(0xf5b69e, 1.45, 20);
    coralRimLight.position.set(4.6, 4.8, 3.6);
    scene.add(coralRimLight);

    var frontSpecLight = new THREE.DirectionalLight(0xdff8ff, 0.78);
    frontSpecLight.position.set(2.2, 3.8, 8.2);
    scene.add(frontSpecLight);

    var bottomFill = new THREE.PointLight(0x8db9f0, 1.15, 14);
    bottomFill.position.set(0, -4.0, 3.2);
    scene.add(bottomFill);

    /* ---------- Floor Contact Shadow ---------- */
    var floorShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 5.6),
      new THREE.MeshBasicMaterial({
        map: createShadowTexture(),
        transparent: true,
        opacity: 0.72,
        depthWrite: false
      })
    );
    floorShadow.rotation.x = -Math.PI / 2;
    floorShadow.position.set(0, -3.15, 0);
    scene.add(floorShadow);

    /* ========================================================================
       PHOTOREALISTIC GLOSSY BLACK FLAGSHIP 3D SMARTPHONE (Consistent Throughout)
       ======================================================================== */
    var phoneGroup = new THREE.Group();
    scene.add(phoneGroup);

    var PHONE_W = 2.46;
    var PHONE_H = 5.06;
    var PHONE_R = 0.36;
    var PHONE_DEPTH = 0.20;

    // Consistent glossy obsidian-black metallic side frame
    var frameMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x11141c),
      metalness: 0.92,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 2.0
    });

    var frameGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(PHONE_W, PHONE_H, PHONE_R), {
      depth: PHONE_DEPTH,
      bevelEnabled: true,
      bevelThickness: 0.036,
      bevelSize: 0.032,
      bevelSegments: 6,
      curveSegments: 26
    });
    frameGeo.center();
    var frameMesh = new THREE.Mesh(frameGeo, frameMat);
    frameMesh.castShadow = true;
    frameMesh.receiveShadow = true;
    phoneGroup.add(frameMesh);

    // Physical glossy dark metallic side buttons (mute, volume up/down, power)
    var btnMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x1a1f2b),
      metalness: 0.94,
      roughness: 0.15,
      clearcoat: 0.95,
      clearcoatRoughness: 0.05
    });
    function addSideButton(x, y, h){
      var m = new THREE.Mesh(new THREE.BoxGeometry(0.055, h, 0.085), btnMat);
      m.position.set(x, y, 0);
      phoneGroup.add(m);
    }
    addSideButton(-PHONE_W / 2 - 0.035, 1.38, 0.24);
    addSideButton(-PHONE_W / 2 - 0.035, 0.90, 0.44);
    addSideButton(-PHONE_W / 2 - 0.035, 0.34, 0.44);
    addSideButton(PHONE_W / 2 + 0.035, 0.68, 0.68);

    // Glossy obsidian back glass panel
    var backGlassMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x070a11),
      metalness: 0.36,
      roughness: 0.07,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.85
    });
    var backPanelGeo = new THREE.ShapeGeometry(createRoundedRectShape(PHONE_W - 0.08, PHONE_H - 0.08, PHONE_R - 0.04), 24);
    var backPanel = new THREE.Mesh(backPanelGeo, backGlassMat);
    backPanel.rotation.y = Math.PI;
    backPanel.position.z = -0.138;
    phoneGroup.add(backPanel);

    // Rear Triple-Lens Flagship Camera Island
    var camModule = new THREE.Group();
    camModule.position.set(0.46, 1.58, -0.152);
    phoneGroup.add(camModule);

    var camPlateauGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(1.06, 1.08, 0.24), {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 4,
      curveSegments: 16
    });
    camPlateauGeo.center();
    camModule.add(new THREE.Mesh(camPlateauGeo, backGlassMat));

    var lensRingMat = new THREE.MeshPhysicalMaterial({ color: 0x2f3747, metalness: 0.96, roughness: 0.14, clearcoat: 0.9 });
    var lensGlassMat = new THREE.MeshPhysicalMaterial({ color: 0x040812, metalness: 0.18, roughness: 0.04, clearcoat: 1.0, clearcoatRoughness: 0.02, reflectivity: 1.0 });
    var lensCoreMat = new THREE.MeshStandardMaterial({ color: 0x0d2648, metalness: 0.85, roughness: 0.12, emissive: 0x09243c, emissiveIntensity: 0.6 });

    var lensCoords = [[-0.24, 0.25], [-0.24, -0.25], [0.24, 0.0]];
    for(var l = 0; l < lensCoords.length; l++){
      var lx = lensCoords[l][0], ly = lensCoords[l][1];
      var ring = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.21, 0.06, 26), lensRingMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(lx, ly, -0.032);
      camModule.add(ring);

      var glass = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.065, 22), lensGlassMat);
      glass.rotation.x = Math.PI / 2;
      glass.position.set(lx, ly, -0.035);
      camModule.add(glass);

      var optic = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 16), lensCoreMat);
      optic.scale.set(1, 1, 0.35);
      optic.position.set(lx, ly, -0.062);
      camModule.add(optic);
    }

    var flashMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 0.03, 18),
      new THREE.MeshStandardMaterial({ color: 0xf7e7c4, roughness: 0.2, metalness: 0.3, emissive: 0xfff3d6, emissiveIntensity: 0.25 })
    );
    flashMesh.rotation.x = Math.PI / 2;
    flashMesh.position.set(0.24, 0.31, -0.025);
    camModule.add(flashMesh);

    var lidarMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.03, 18),
      new THREE.MeshStandardMaterial({ color: 0x070a10, roughness: 0.1, metalness: 0.5 })
    );
    lidarMesh.rotation.x = Math.PI / 2;
    lidarMesh.position.set(0.24, -0.31, -0.025);
    camModule.add(lidarMesh);

    // Front glossy piano-black bezel
    var bezelMat = new THREE.MeshPhysicalMaterial({
      color: 0x04060b,
      metalness: 0.18,
      roughness: 0.07,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04
    });
    var bezelGeo = new THREE.ShapeGeometry(createRoundedRectShape(PHONE_W - 0.05, PHONE_H - 0.05, PHONE_R - 0.02), 24);
    var bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
    bezelMesh.position.z = 0.1375; // sits just in front of the frame face (was coplanar = z-fighting flicker)
    phoneGroup.add(bezelMesh);

    // Front illuminated Universal AI Chatbot screen
    var dynamicScreen = createDynamicPhoneScreen();
    var screenTex = dynamicScreen.texture;
    var screenW = PHONE_W - 0.18;
    var screenH = PHONE_H - 0.20;
    var screenGeo = new THREE.ShapeGeometry(createRoundedRectShape(screenW, screenH, 0.27), 24);
    var posAttr = screenGeo.attributes.position;
    var uvAttr = screenGeo.attributes.uv;
    for(var ui = 0; ui < posAttr.count; ui++){
      uvAttr.setXY(ui, (posAttr.getX(ui) + screenW / 2) / screenW, (posAttr.getY(ui) + screenH / 2) / screenH);
    }
    uvAttr.needsUpdate = true;

    var screenMat = new THREE.MeshStandardMaterial({
      map: screenTex,
      emissiveMap: screenTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.0,
      color: new THREE.Color(0x090d14),
      roughness: 0.12,
      metalness: 0.05
    });
    var screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.z = 0.139;
    phoneGroup.add(screenMesh);

    // Subtle animated specular glass sweep over screen
    var sweepTex = createGlassSweepTexture();
    sweepTex.wrapS = THREE.ClampToEdgeWrapping;
    sweepTex.wrapT = THREE.ClampToEdgeWrapping;
    var sweepMat = new THREE.MeshBasicMaterial({
      map: sweepTex,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var sweepMesh = new THREE.Mesh(screenGeo, sweepMat);
    sweepMesh.position.z = 0.143;
    phoneGroup.add(sweepMesh);

    // Dynamic Island pill & front lens
    var islandMesh = new THREE.Mesh(
      new THREE.ShapeGeometry(createRoundedRectShape(0.62, 0.15, 0.075), 16),
      new THREE.MeshBasicMaterial({ color: 0x030408 })
    );
    islandMesh.position.set(0, screenH / 2 - 0.20, 0.141);
    phoneGroup.add(islandMesh);

    var frontCam = new THREE.Mesh(
      new THREE.CircleGeometry(0.04, 16),
      new THREE.MeshStandardMaterial({ color: 0x102845, metalness: 0.9, roughness: 0.1 })
    );
    frontCam.position.set(0.18, screenH / 2 - 0.20, 0.142);
    phoneGroup.add(frontCam);

    // Glossy clearcoat front glass layer
    var frontGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.13,
      roughness: 0.04,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 1.0,
      envMapIntensity: 1.85,
      depthWrite: false
    });
    var frontGlass = new THREE.Mesh(bezelGeo, frontGlassMat);
    frontGlass.position.z = 0.145;
    phoneGroup.add(frontGlass);

    /* ========================================================================
       GLOWING 3D SCREEN PORTAL
       ======================================================================== */
    function makeAdditiveMat(tex, opacity){
      return new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
    }

    var PORTAL_Y = 0.32;
    var PORTAL_Z = 0.148;
    var portalGroup = new THREE.Group();
    portalGroup.position.set(0, PORTAL_Y, PORTAL_Z);
    phoneGroup.add(portalGroup);

    var portalVortexMat = makeAdditiveMat(createPortalVortexTexture(), 0);
    var portalVortex = new THREE.Mesh(new THREE.PlaneGeometry(1.94, 1.94), portalVortexMat);
    portalGroup.add(portalVortex);

    var portalGlowMat = makeAdditiveMat(
      createRadialGlowTexture('rgba(205,255,255,0.92)', 'rgba(42,232,255,0.52)', 'rgba(20,140,190,0)'),
      0
    );
    var portalGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.65, 2.65), portalGlowMat);
    portalGlow.position.z = 0.005;
    portalGroup.add(portalGlow);

    var ringMat1 = new THREE.MeshBasicMaterial({ color: 0xe9e8f8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    var portalRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.018, 12, 64), ringMat1);
    portalRing1.position.z = 0.01;
    portalGroup.add(portalRing1);

    var ringMat2 = new THREE.MeshBasicMaterial({ color: 0x8db9f0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    var portalRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.012, 12, 48), ringMat2);
    portalRing2.position.z = 0.014;
    portalGroup.add(portalRing2);

    var rippleMat = new THREE.MeshBasicMaterial({ color: 0xe9e8f8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    var portalRipple = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.77, 64), rippleMat);
    portalRipple.position.z = 0.018;
    portalGroup.add(portalRipple);

    var portalLight = new THREE.PointLight(0x8db9f0, 0, 6.8);
    portalLight.position.set(0, PORTAL_Y, 0.58);
    phoneGroup.add(portalLight);

    // Floating cyan portal energy motes
    var moteCount = 24;
    var moteGeo = new THREE.BufferGeometry();
    var motePositions = new Float32Array(moteCount * 3);
    var moteSeeds = [];
    for(var m = 0; m < moteCount; m++){
      var ang = Math.random() * Math.PI * 2;
      var rad = 0.25 + Math.random() * 0.58;
      motePositions[m * 3] = Math.cos(ang) * rad;
      motePositions[m * 3 + 1] = Math.sin(ang) * rad;
      motePositions[m * 3 + 2] = Math.random() * 0.8;
      moteSeeds.push({ angle: ang, rad: rad, speed: 0.4 + Math.random() * 0.8, phase: Math.random() * Math.PI * 2 });
    }
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    var moteMat = new THREE.PointsMaterial({
      size: 0.09,
      map: createRadialGlowTexture('rgba(230,255,255,1)', 'rgba(60,240,255,0.6)', 'rgba(0,0,0,0)'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var portalMotes = new THREE.Points(moteGeo, moteMat);
    portalGroup.add(portalMotes);

    /* ========================================================================
       ARTICULATED 3D AI ROBOT (Parented inside Phone + Clipped by Screen Plane)
       ======================================================================== */
    var screenClipPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    var clipList = [screenClipPlane];

    var rbtPearlMat = new THREE.MeshPhysicalMaterial({
      color: 0xf1f6fc,
      roughness: 0.16,
      metalness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.35,
      clippingPlanes: clipList,
      clipShadows: true
    });
    var rbtMetalMat = new THREE.MeshPhysicalMaterial({
      color: 0x7b899e,
      roughness: 0.24,
      metalness: 0.88,
      clearcoat: 0.5,
      clippingPlanes: clipList,
      clipShadows: true
    });
    var rbtVisorMat = new THREE.MeshPhysicalMaterial({
      color: 0x061024,
      roughness: 0.05,
      metalness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.7,
      clippingPlanes: clipList,
      clipShadows: true
    });
    var rbtCyanMat = new THREE.MeshStandardMaterial({
      color: 0x8db9f0,
      emissive: 0x8db9f0,
      emissiveIntensity: 2.0,
      roughness: 0.15,
      clippingPlanes: clipList
    });
    var rbtCheekMat = new THREE.MeshBasicMaterial({
      color: 0xf5b69e,
      transparent: true,
      opacity: 0.55,
      clippingPlanes: clipList
    });

    var robotAnchor = new THREE.Group();
    robotAnchor.position.set(0, PORTAL_Y - 0.12, 0);
    phoneGroup.add(robotAnchor);

    var robotGroup = new THREE.Group();
    robotAnchor.add(robotGroup);

    // Sculpted upper & lower torso (lower half remains clipped inside portal)
    var torsoPts = [
      new THREE.Vector2(0.01, -0.78),
      new THREE.Vector2(0.24, -0.74),
      new THREE.Vector2(0.39, -0.52),
      new THREE.Vector2(0.47, -0.18),
      new THREE.Vector2(0.49, 0.10),
      new THREE.Vector2(0.41, 0.34),
      new THREE.Vector2(0.26, 0.44),
      new THREE.Vector2(0.01, 0.45)
    ];
    var torsoMesh = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 34), rbtPearlMat);
    torsoMesh.scale.set(1.0, 1.0, 0.88);
    torsoMesh.castShadow = true;
    robotGroup.add(torsoMesh);

    var waistTrim = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.018, 12, 44), rbtCyanMat);
    waistTrim.rotation.x = Math.PI / 2;
    waistTrim.position.y = -0.34;
    waistTrim.scale.set(1.0, 0.88, 1.0);
    robotGroup.add(waistTrim);

    var collar = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.055, 14, 34), rbtMetalMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.44;
    robotGroup.add(collar);

    // Chest equalizer panel
    var chestFrame = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.24, 0.08), rbtVisorMat);
    chestFrame.position.set(0, 0.08, 0.40);
    chestFrame.rotation.x = -0.12;
    robotGroup.add(chestFrame);

    var eqBars = [];
    for(var b = 0; b < 5; b++){
      var bar = createCapsule(0.018, 0.08, rbtCyanMat);
      bar.position.set((b - 2) * 0.068, 0.08, 0.445);
      bar.rotation.x = -0.12;
      robotGroup.add(bar);
      eqBars.push(bar);
    }

    // Articulated Robot Head
    var headGroup = new THREE.Group();
    headGroup.position.set(0, 0.84, 0.04);
    robotGroup.add(headGroup);

    var headShell = new THREE.Mesh(new THREE.SphereGeometry(0.54, 36, 28), rbtPearlMat);
    headShell.scale.set(1.16, 0.94, 0.92);
    headShell.castShadow = true;
    headGroup.add(headShell);

    var visor = new THREE.Mesh(new THREE.SphereGeometry(0.46, 32, 24), rbtVisorMat);
    visor.scale.set(1.14, 0.78, 0.62);
    visor.position.set(0, -0.01, 0.25);
    headGroup.add(visor);

    // Normal blinking cyan eyes
    var eyesNormalGroup = new THREE.Group();
    headGroup.add(eyesNormalGroup);

    var eyeLeft = createCapsule(0.060, 0.075, rbtCyanMat);
    eyeLeft.position.set(-0.18, 0.04, 0.515);
    eyeLeft.scale.set(1, 1, 0.45);
    var eyeRight = createCapsule(0.060, 0.075, rbtCyanMat);
    eyeRight.position.set(0.18, 0.04, 0.515);
    eyeRight.scale.set(1, 1, 0.45);
    eyesNormalGroup.add(eyeLeft, eyeRight);

    // Happy arched cyan eyes
    var eyesHappyGroup = new THREE.Group();
    eyesHappyGroup.visible = false;
    headGroup.add(eyesHappyGroup);

    var happyArcGeo = new THREE.TorusGeometry(0.082, 0.024, 12, 24, Math.PI);
    var happyL = new THREE.Mesh(happyArcGeo, rbtCyanMat);
    happyL.position.set(-0.18, 0.02, 0.52);
    var happyR = new THREE.Mesh(happyArcGeo, rbtCyanMat);
    happyR.position.set(0.18, 0.02, 0.52);
    eyesHappyGroup.add(happyL, happyR);

    // Smile & animated talking mouth
    var mouthSmile = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.018, 10, 24, Math.PI * 0.85), rbtCyanMat);
    mouthSmile.rotation.z = Math.PI + Math.PI * 0.075;
    mouthSmile.position.set(0, -0.11, 0.515);
    headGroup.add(mouthSmile);

    var mouthTalk = new THREE.Mesh(new THREE.SphereGeometry(0.065, 16, 16), rbtCyanMat);
    mouthTalk.scale.set(1.25, 0.55, 0.35);
    mouthTalk.position.set(0, -0.145, 0.518);
    mouthTalk.visible = false;
    headGroup.add(mouthTalk);

    // Soft cheek glow accents
    var cheekGeo = new THREE.CircleGeometry(0.048, 16);
    var cheekL = new THREE.Mesh(cheekGeo, rbtCheekMat);
    cheekL.position.set(-0.31, -0.09, 0.465);
    cheekL.rotation.y = -0.35;
    var cheekR = new THREE.Mesh(cheekGeo, rbtCheekMat);
    cheekR.position.set(0.31, -0.09, 0.465);
    cheekR.rotation.y = 0.35;
    headGroup.add(cheekL, cheekR);

    // Side ear pods with glowing rings
    var sides = [-1, 1];
    for(var s = 0; s < sides.length; s++){
      var pod = new THREE.Group();
      pod.position.set(sides[s] * 0.62, 0, 0);
      var outer = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.09, 22), rbtMetalMat);
      outer.rotation.z = Math.PI / 2;
      var ledRing = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.016, 10, 24), rbtCyanMat);
      ledRing.rotation.y = Math.PI / 2;
      ledRing.position.x = sides[s] * 0.048;
      var ledCore = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.10, 18), rbtCyanMat);
      ledCore.rotation.z = Math.PI / 2;
      pod.add(outer, ledRing, ledCore);
      headGroup.add(pod);
    }

    // Antenna with glowing cyan orb
    var antennaGroup = new THREE.Group();
    antennaGroup.position.set(0, 0.49, 0);
    headGroup.add(antennaGroup);

    var antStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.22, 12), rbtMetalMat);
    antStem.position.y = 0.11;
    var antOrb = new THREE.Mesh(new THREE.SphereGeometry(0.072, 18, 18), rbtCyanMat);
    antOrb.position.y = 0.24;
    antennaGroup.add(antStem, antOrb);

    // Articulated 3D floating hands with fingers
    function createArticulatedHand(isLeft){
      var handRoot = new THREE.Group();
      var palm = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 16), rbtPearlMat);
      palm.scale.set(1.05, 0.95, 0.56);
      handRoot.add(palm);

      var wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.07, 16), rbtMetalMat);
      wrist.position.y = -0.14;
      handRoot.add(wrist);

      var fingers = [];
      var specs = [
        { x: -0.09, len: 0.13 },
        { x: -0.03, len: 0.16 },
        { x: 0.03, len: 0.155 },
        { x: 0.09, len: 0.12 }
      ];
      for(var fi = 0; fi < specs.length; fi++){
        var fPivot = new THREE.Group();
        fPivot.position.set(specs[fi].x, 0.09, 0);
        var fMesh = createCapsule(0.025, specs[fi].len, rbtPearlMat);
        fMesh.position.y = specs[fi].len * 0.55;
        fPivot.add(fMesh);
        handRoot.add(fPivot);
        fingers.push(fPivot);
      }

      var thumbPivot = new THREE.Group();
      var dir = isLeft ? -1 : 1;
      thumbPivot.position.set(dir * 0.125, -0.01, 0.02);
      thumbPivot.rotation.z = dir * 0.65;
      var thumbMesh = createCapsule(0.026, 0.09, rbtPearlMat);
      thumbMesh.position.y = 0.05;
      thumbPivot.add(thumbMesh);
      handRoot.add(thumbPivot);

      return { root: handRoot, fingers: fingers };
    }

    var leftHand = createArticulatedHand(true);
    leftHand.root.position.set(-0.62, 0.12, 0.36);
    robotGroup.add(leftHand.root);

    var rightHand = createArticulatedHand(false);
    rightHand.root.position.set(0.62, 0.12, 0.36);
    robotGroup.add(rightHand.root);

    /* ---------- Subtle Pointer Parallax ---------- */
    var pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
    const pointerMove = function(e){
      var w = window.innerWidth, h = window.innerHeight;
      if(w > 0 && h > 0){
        pointer.targetX = (e.clientX / w) * 2 - 1;
        pointer.targetY = -((e.clientY / h) * 2 - 1);
      }
    };
    const pointerLeave = function(){
      pointer.targetX = 0;
      pointer.targetY = 0;
    };
    window.addEventListener('pointermove',pointerMove); window.addEventListener('pointerleave',pointerLeave); removePointer = ()=>{window.removeEventListener('pointermove',pointerMove);window.removeEventListener('pointerleave',pointerLeave);};

    /* ---------- Responsive Frame-Synced Viewport Sizing ---------- */
    var lastW = 0, lastH = 0, lastBW = 0, lastBH = 0;
    var tmpPoint = new THREE.Vector3();
    var tmpNormal = new THREE.Vector3();
    var camLookAt = new THREE.Vector3();

    function syncStageSize(){
      var w = Math.max(window.innerWidth || 0, 320);
      var h = Math.max(window.innerHeight || 0, 320);
      if(w !== lastW || h !== lastH){
        lastW = w;
        lastH = h;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.fov = w < h ? lerp(44, 34, clamp01(w / h)) : 34;
        camera.updateProjectionMatrix();
      }
      var bw = bubbleZoneEl.clientWidth || w;
      var bh = bubbleZoneEl.clientHeight || h;
      if(bw > 0 && bh > 0 && (bw !== lastBW || bh !== lastBH)){
        lastBW = bw;
        lastBH = bh;
        sceneEl.style.setProperty('--s', (Math.min(bw / 760, bh / 820) * 0.94).toFixed(4));
      }
    }

    /* ========================================================================
       7. CONTINUOUS 60FPS ANIMATION LOOP (0.0s -> 15.2s+ LIVING IDLE)
       ======================================================================== */
    function animate(now){
      if(stopped)return;
      frame = requestAnimationFrame(animate);
      syncStageSize();

      var t = (now - startTimeMs) / 1000;

      pointer.x = lerp(pointer.x, pointer.targetX, 0.06);
      pointer.y = lerp(pointer.y, pointer.targetY, 0.06);

      /* --- 1. Smooth World-Space Shift at 3.0s (Desktop left glide, Mobile gentle upward shift) --- */
      var isDesktop = lastW > 820;
      var overlayGlide = easeInOutCubic((t - 3.0) / 1.25);
      var phoneShiftX = isDesktop ? lerp(0, -1.55, overlayGlide) : 0;
      var phoneShiftY = isDesktop ? 0 : lerp(0, 1.65, overlayGlide);

      /* --- 2. Cinematic Low-Angle Dolly-In & Orbital Sweep (0.0s - 3.0s) --- */
      var introP = easeInOutCubic(t / 3.0);
      var camAngle = lerp(-2.25, 0.20, introP);
      var camRadius = lerp(7.7, 9.65, introP) + (isDesktop ? 0 : overlayGlide * 3.5);
      var camY = lerp(-1.18, 0.32, introP);
      var idleDrift = t > 3.0 ? Math.sin((t - 3.0) * 0.55) * 0.14 : 0;

      camera.position.set(
        Math.sin(camAngle) * camRadius + idleDrift,
        camY + Math.cos(t * 0.45) * 0.06,
        Math.cos(camAngle) * camRadius
      );
      camLookAt.set(isDesktop ? lerp(0, 0.06, overlayGlide) : 0, lerp(-0.35, 0.08, introP), 0);
      camera.lookAt(camLookAt);

      /* --- 3. Phone Smooth Entry & Living Floating Idle --- */
      var phoneGlide = easeOutCubic(t / 2.2);
      var hoverY = Math.sin(t * 1.35) * 0.095;
      var parallaxAmt = smoothstep(3.0, 4.5, t);

      phoneGroup.position.set(
        phoneShiftX,
        lerp(-0.92, 0.04, phoneGlide) + phoneShiftY + hoverY,
        0
      );
      phoneGroup.rotation.set(
        lerp(0.28, -0.06, introP) + pointer.y * 0.10 * parallaxAmt,
        lerp(-0.52, -0.22, introP) + pointer.x * 0.14 * parallaxAmt,
        lerp(-0.14, 0.055, introP) + Math.sin(t * 0.9) * 0.015
      );

      floorShadow.position.x = phoneShiftX;
      floorShadow.scale.setScalar(1.0 - hoverY * 0.45);
      floorShadow.material.opacity = lerp(0.22, 0.72, phoneGlide);

      /* --- 4. Screen Wake (1.7s - 2.7s), Specular Glass Sweep & Shimmer --- */
      var screenWake = smoothstep(1.7, 2.7, t);
      var portalPhase = clamp01(smoothstep(3.0, 4.5, t) - smoothstep(13.8, 15.0, t));
      var idleShimmer = t > 15.2 ? (0.95 + 0.05 * Math.sin(t * 1.8)) : 1.0;

      var screenBright = screenWake * lerp(1.0, 0.46, portalPhase) * idleShimmer;
      screenMat.emissiveIntensity = screenBright * 0.92;
      screenMat.color.setRGB(
        lerp(0.05, 0.95, screenBright),
        lerp(0.06, 0.95, screenBright),
        lerp(0.10, 0.98, screenBright)
      );

      // Periodic glossy glass reflection sweep
      var sweepCycle = ((t + 1.2) % 6.5) / 6.5;
      sweepTex.offset.x = lerp(-1.1, 1.1, sweepCycle);
      sweepMat.opacity = screenWake * 0.45 * Math.sin(clamp01(sweepCycle) * Math.PI);

      // Update dynamic on-screen mobile text showcase after robot returns (14.5s+)
      dynamicScreen.update(t, now);

      cyanRimLight.intensity = lerp(2.1, 3.0, portalPhase);

      /* --- 5. Glowing 3D Screen Portal (Opens 3.0s - 4.0s, Closes 14.2s - 15.2s) --- */
      var portalOpen = smoothstep(3.0, 4.0, t);
      var portalClose = smoothstep(14.2, 15.2, t);
      var portalAmt = clamp01(portalOpen - portalClose);
      var portalPulse = 1.0 + Math.sin(t * 4.0) * 0.045;

      portalGroup.scale.setScalar(Math.max(0.001, portalAmt * portalPulse));
      portalVortex.rotation.z = t * 0.85;
      portalRing1.rotation.z = -t * 1.1;
      portalRing2.rotation.z = t * 1.45;

      portalVortexMat.opacity = 0.92 * portalAmt;
      portalGlowMat.opacity = 0.78 * portalAmt;
      ringMat1.opacity = 0.85 * portalAmt;
      ringMat2.opacity = 0.65 * portalAmt;
      portalLight.intensity = 3.2 * portalAmt;

      if(t >= 3.0 && t <= 4.3){
        var rpOpen = clamp01((t - 3.0) / 1.3);
        portalRipple.scale.setScalar(0.35 + easeOutCubic(rpOpen) * 1.55);
        rippleMat.opacity = (1 - rpOpen) * 0.85;
      } else if(t >= 14.1 && t <= 15.2){
        var rpClose = clamp01((t - 14.1) / 1.1);
        portalRipple.scale.setScalar(1.65 - easeInOutCubic(rpClose) * 1.35);
        rippleMat.opacity = Math.sin(rpClose * Math.PI) * 0.75;
      } else {
        rippleMat.opacity = 0;
      }

      moteMat.opacity = 0.82 * portalAmt;
      if(portalAmt > 0.01){
        var arr = moteGeo.attributes.position.array;
        for(var mi = 0; mi < moteCount; mi++){
          var seed = moteSeeds[mi];
          var prog = (t * seed.speed + seed.phase) % 1.0;
          var a = seed.angle + t * 0.6;
          var r = seed.rad * (0.8 + prog * 0.4);
          arr[mi * 3] = Math.cos(a) * r;
          arr[mi * 3 + 1] = Math.sin(a) * r;
          arr[mi * 3 + 2] = prog * 0.95;
        }
        moteGeo.attributes.position.needsUpdate = true;
      }

      /* --- 7. Robot Half-Body Emergence (3.0s - 4.7s) & Smooth Return (13.2s - 14.5s) --- */
      var emergeIn = easeOutBack((t - 3.1) / 1.6);
      var emergeOut = easeInOutCubic((t - 13.2) / 1.3);
      var emergeT = clamp01(emergeIn - emergeOut);

      robotGroup.visible = emergeT > 0.005;

      var rbtHover = Math.sin(t * 2.6) * 0.042 * emergeT;
      robotGroup.position.set(
        0,
        lerp(-0.42, 0.05, emergeT) + rbtHover,
        lerp(-1.35, 0.36, emergeT)
      );
      robotGroup.rotation.set(
        lerp(0.45, 0.24, emergeT),
        Math.sin(t * 1.1) * 0.06 * emergeT,
        Math.sin(t * 1.6) * 0.025 * emergeT
      );

      // Head tilts warmly toward login panel + speaking nods
      var lookAtForm = smoothstep(4.5, 5.5, t) * (1 - smoothstep(12.9, 13.5, t)) * 0.16;
      var headCurious = Math.sin((t - 4.0) * 1.3) * 0.11;
      var headNod = (t > 7.3 && t < 12.3) ? Math.sin((t - 7.3) * 3.1) * 0.055 : 0;
      headGroup.rotation.set(
        -0.20 + headNod + pointer.y * 0.12 * emergeT,
        (lookAtForm + headCurious) * emergeT + pointer.x * 0.20 * emergeT,
        Math.sin(t * 1.5) * 0.055 * emergeT
      );

      antennaGroup.rotation.z = Math.sin(t * 3.2) * 0.18;
      antennaGroup.rotation.x = Math.cos(t * 2.4) * 0.10;

      // Eyes: happy arched eyes 4.7s - 12.3s; natural blinking otherwise
      var isHappy = t >= 4.7 && t <= 12.3;
      eyesNormalGroup.visible = !isHappy;
      eyesHappyGroup.visible = isHappy;
      if(!isHappy){
        var bt = t % 3.8;
        var bScale = (bt > 3.55 && bt < 3.72) ? 0.1 : 1.0;
        eyeLeft.scale.y = bScale;
        eyeRight.scale.y = bScale;
      }

      // Talking mouth & pulsing cyan chest equalizer bars (7.3s - 12.3s)
      var isTalking = t >= 7.3 && t <= 12.3;
      mouthSmile.visible = !isTalking;
      mouthTalk.visible = isTalking;
      if(isTalking){
        mouthTalk.scale.y = 0.35 + Math.abs(Math.sin(t * 12.5)) * 0.7;
      }
      for(var ei = 0; ei < eqBars.length; ei++){
        var spd = isTalking ? (9.5 + ei * 1.8) : (2.6 + ei * 0.5);
        var amp = isTalking ? 0.65 : 0.22;
        eqBars[ei].scale.y = 0.55 + (0.5 + 0.5 * Math.sin(t * spd + ei * 1.1)) * amp;
      }

      // Left Hand Gestures: Beckoning (4.7s - 7.3s), Talking Idle, Goodbye Wave (12.3s - 13.4s)
      if(t >= 4.7 && t < 7.35){
        var gIn = smoothstep(4.7, 5.15, t);
        var gOut = smoothstep(6.95, 7.35, t);
        var gAmt = clamp01(gIn - gOut);
        var curlWave = Math.sin((t - 4.9) * 7.2) * 0.5 + 0.5;
        leftHand.root.position.set(
          lerp(-0.62, -0.54, gAmt),
          lerp(0.12, 0.36, gAmt) + Math.sin(t * 2.5) * 0.02,
          lerp(0.36, 0.72, gAmt)
        );
        leftHand.root.rotation.set(
          lerp(0.1, -0.35 - curlWave * 0.28, gAmt),
          lerp(0.1, 0.35, gAmt),
          lerp(0.15, -0.25, gAmt)
        );
        for(var lf = 0; lf < leftHand.fingers.length; lf++){
          var dCurl = Math.sin((t - 4.9 - lf * 0.06) * 7.2) * 0.5 + 0.5;
          leftHand.fingers[lf].rotation.x = gAmt * dCurl * 1.05;
        }
      } else if(t >= 12.3 && t <= 13.4){
        var wIn = smoothstep(12.3, 12.52, t);
        var wOut = smoothstep(13.1, 13.4, t);
        var wAmt = clamp01(wIn - wOut);
        leftHand.root.position.set(
          lerp(-0.62, -0.66, wAmt),
          lerp(0.12, 0.46, wAmt),
          lerp(0.36, 0.62, wAmt)
        );
        leftHand.root.rotation.set(0, 0.15, Math.sin((t - 12.3) * 14.0) * 0.45 * wAmt);
        for(var wf = 0; wf < leftHand.fingers.length; wf++){
          leftHand.fingers[wf].rotation.x = 0.08;
        }
      } else {
        var tuck = 1 - emergeT;
        leftHand.root.position.set(-0.60 + tuck * 0.18, 0.10 + Math.sin(t * 2.4) * 0.045, 0.38 - tuck * 0.25);
        leftHand.root.rotation.set(0.12, 0.15, 0.14 + Math.sin(t * 2.0) * 0.06);
        for(var rf = 0; rf < leftHand.fingers.length; rf++){
          leftHand.fingers[rf].rotation.x = 0.18;
        }
      }

      // Right Hand relaxed expressive floating hover
      var tuckR = 1 - emergeT;
      rightHand.root.position.set(0.60 - tuckR * 0.18, 0.10 + Math.cos(t * 2.2) * 0.048, 0.38 - tuckR * 0.25);
      rightHand.root.rotation.set(0.10, -0.15, -0.14 + Math.cos(t * 1.9) * 0.07);
      for(var rhf = 0; rhf < rightHand.fingers.length; rhf++){
        rightHand.fingers[rhf].rotation.x = 0.18;
      }

      /* --- 8. Sync World-Space Screen Clipping Plane Every Frame --- */
      phoneGroup.updateMatrixWorld(true);
      tmpPoint.set(0, 0, 0.140).applyMatrix4(phoneGroup.matrixWorld);
      tmpNormal.set(0, 0, 1).transformDirection(phoneGroup.matrixWorld).normalize();
      screenClipPlane.setFromNormalAndCoplanarPoint(tmpNormal, tmpPoint);

      renderer.render(scene, camera);
    }

    syncStageSize();
    startTimeline();
    frame = requestAnimationFrame(animate);
  }


 try { init3DStage(); } catch(e) { cancelAnimationFrame(frame); fallbackEl.hidden=false; startTimeline(); }
 return ()=>{stopped=true;cancelAnimationFrame(frame);clearTimeout(splitTimer);resetBubbles();removePointer();disposeStage();};
}
