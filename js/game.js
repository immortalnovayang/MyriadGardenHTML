import { CONFIG } from './configs.js';
import { Unit, Enemy, Projectile, Particle, VisualEffect } from './entities.js';
import { UI } from './ui.js';

class Game {
    constructor() {
        this.canvas = document.getElementById('game-canvas');
        this.ctx = this.canvas.getContext('2d');

        // Canvas Size logic
        this.canvas.width = CONFIG.GRID.START_X * 2 + CONFIG.GRID.COLS * CONFIG.GRID.CELL_WIDTH;
        this.canvas.height = 400; // Enough for 3 rows + padding

        // ---- PixiJS Setup ----
        this.pixiApp = null;
        this.pixiReady = false;
        this.initPixi();

        this.state = {
            timeRemaining: CONFIG.LEVEL.TOTAL_TIME,
            stageName: "Loading...",
            baseHp: CONFIG.PLAYER.MAX_HP,
            mp: CONFIG.PLAYER.INITIAL_MP,
            maxMp: CONFIG.PLAYER.MAX_MP,
            hand: [],
            deck: [],
            discardPile: [],
            selectedCardIndex: -1,

            // Entities
            units: [],
            enemies: [],
            projectiles: [],
            particles: [],

            // Systems
            mpTimer: 0,
            drawTimer: 0,
            spawnTimer: 0,
            gameActive: false,
            victory: false
        };

        this.images = {}; // Image Cache
        this.lastTime = 0;

        this.init();
    }

    async initPixi() {
        // Create PixiJS Application
        this.pixiApp = new PIXI.Application();
        await this.pixiApp.init({
            width: this.canvas.width,
            height: this.canvas.height,
            backgroundAlpha: 0, // Transparent so Canvas grid shows through
            antialias: true,
        });
        // Append Pixi canvas to the same wrapper
        const wrapper = document.getElementById('canvas-wrapper');
        this.pixiApp.canvas.style.position = 'absolute';
        this.pixiApp.canvas.style.top = '0';
        this.pixiApp.canvas.style.left = '0';
        this.pixiApp.canvas.style.pointerEvents = 'none'; // Let clicks pass through to game-canvas
        wrapper.appendChild(this.pixiApp.canvas);

        this.pixiReady = true;
        console.log('[PixiJS] Application initialized.');

        // Setup containers on PixiJS stage (layered from bottom to top)
        this.gridContainer = new PIXI.Container(); // Grid lines (bottom layer)
        this.entityContainer = new PIXI.Container(); // Units and Enemies
        this.projectileContainer = new PIXI.Container(); // Projectiles
        this.particleContainer = new PIXI.Container(); // Particles
        this.vfxContainer = new PIXI.Container(); // VFX (top layer)

        this.pixiApp.stage.addChild(this.gridContainer);
        this.pixiApp.stage.addChild(this.entityContainer);
        this.pixiApp.stage.addChild(this.projectileContainer);
        this.pixiApp.stage.addChild(this.particleContainer);
        this.pixiApp.stage.addChild(this.vfxContainer);

        // Initialize PixiJS VFX array
        this.pixiVisualEffects = [];

        // Sprite pools for entity management (sprite reuse)
        this.entitySprites = new Map(); // Maps entity object -> PIXI.Sprite
        this.projectileSprites = new Map();
        this.particleSprites = [];

        // Create static grid on PixiJS layer
        this.createPixiGrid();

        // Load PixiJS textures after app is ready
        await this.loadAssetsPixi();

        // Apply Bloom Filter if available
        // (Disabled: pixi-filters incompatible with PixiJS v8)
    }

    // ... (createPixiVisualEffect methods) ...

    createPixiVisualEffect(x, y, type, options = {}) {
        if (!this.pixiReady) return null;

        const effect = {
            graphics: new PIXI.Graphics(),
            x: x,
            y: y,
            type: type,
            life: 0,
            maxLife: options.duration || 0.5,
            radius: 0,
            maxRadius: options.maxRadius || 60,
            color: options.color || 0x000000,
            alpha: options.alpha || 0.7,
            dead: false
        };

        effect.graphics.position.set(x, y);

        // Add blur filter for glow effect
        if (options.glow) {
            const blur = new PIXI.BlurFilter();
            blur.blur = 8;
            effect.graphics.filters = [blur];
        }

        this.vfxContainer.addChild(effect.graphics);
        this.pixiVisualEffects.push(effect);
        return effect;
    }

    createFloatingText(x, y, text, color = 0xffffff) {
        if (!this.pixiReady) return;

        const style = new PIXI.TextStyle({
            fontFamily: 'Arial', // Or a custom font if loaded
            fontSize: 24,
            fontWeight: 'bold',
            fill: color,
            stroke: { color: 0x000000, width: 3 }, // Outline
            dropShadow: {
                color: 0x000000,
                blur: 2,
                angle: Math.PI / 6,
                distance: 2,
            },
        });

        const pixiText = new PIXI.Text({ text: text, style: style });
        pixiText.anchor.set(0.5);
        pixiText.position.set(x, y);

        this.vfxContainer.addChild(pixiText);

        // Add to tracking
        this.pixiVisualEffects.push({
            type: 'text',
            displayObject: pixiText,
            life: 0,
            maxLife: 1.0, // 1 second float
            vx: (Math.random() - 0.5) * 20, // Slight horizontal drift
            vy: -50, // Floating up
            startX: x,
            startY: y
        });
    }

    shake(intensity = 5, duration = 0.3) {
        if (!this.pixiReady) return;
        this.shakeTimer = duration;
        this.shakeIntensity = intensity;
    }

    updatePixiVisualEffects(dt) {
        if (!this.pixiReady) return;

        // Screen Shake
        if (this.shakeTimer > 0) {
            this.shakeTimer -= dt;
            const offsetX = (Math.random() - 0.5) * 2 * this.shakeIntensity;
            const offsetY = (Math.random() - 0.5) * 2 * this.shakeIntensity;
            this.pixiApp.stage.position.set(offsetX, offsetY);
        } else {
            this.pixiApp.stage.position.set(0, 0);
        }

        // Dynamic Grid
        if (this.gridGraphics) {
            this.gridGraphics.alpha = 0.15 + Math.sin(Date.now() / 1000) * 0.05;
        }

        this.pixiVisualEffects.forEach(effect => {
            effect.life += dt;
            if (effect.life >= effect.maxLife) {
                effect.life = effect.maxLife;
                effect.dead = true;
            }

            const progress = effect.life / effect.maxLife;

            if (effect.type === 'expanding_circle') {
                effect.radius = effect.maxRadius * Math.sin(progress * Math.PI / 2); // Ease out
                const fadeAlpha = effect.alpha * (1 - progress);

                // Redraw the circle
                effect.graphics.clear();
                effect.graphics.circle(0, 0, effect.radius);
                effect.graphics.fill({ color: effect.color, alpha: fadeAlpha });
            } else if (effect.type === 'text') {
                // Floating text logic
                effect.displayObject.y = effect.startY + effect.vy * Math.pow(progress, 0.5); // Ease out float
                effect.displayObject.x = effect.startX + effect.vx * progress;
                effect.displayObject.alpha = 1 - Math.pow(progress, 3); // Late fade out

                // Scale punch?
                if (progress < 0.2) {
                    const s = 1 + Math.sin(progress * Math.PI * 5) * 0.5;
                    effect.displayObject.scale.set(s);
                } else {
                    effect.displayObject.scale.set(1);
                }
            } else if (effect.type === 'digital_rain') {
                if (effect.life < effect.delay) return; // Wait for delay
                const activeTime = effect.life - effect.delay;
                const activeProgress = activeTime / (effect.maxLife - effect.delay);


                effect.displayObject.alpha = Math.sin(activeProgress * Math.PI); // Fade in then out
                effect.displayObject.y = effect.startY + effect.vy * activeProgress;
            } else if (effect.type === 'deploy_scan') {
                // Draw scanning line
                effect.graphics.clear();
                const scanY = effect.y + (effect.maxRadius) * progress; // maxRadius as Height
                effect.graphics.rect(effect.x - effect.radius, scanY, effect.radius * 2, 4); // radius as Width
                effect.graphics.fill({ color: 0x00FF00, alpha: 1 - progress });

                // Trail
                effect.graphics.rect(effect.x - effect.radius, effect.y, effect.radius * 2, scanY - effect.y);
                effect.graphics.fill({ color: 0x00FF00, alpha: (1 - progress) * 0.2 });
            }
        });

        // Remove dead effects
        this.pixiVisualEffects = this.pixiVisualEffects.filter(effect => {
            if (effect.dead) {
                if (effect.graphics) {
                    this.vfxContainer.removeChild(effect.graphics);
                    effect.graphics.destroy();
                }
                if (effect.displayObject) {
                    this.vfxContainer.removeChild(effect.displayObject);
                    effect.displayObject.destroy();
                }
                return false;
            }
            return true;
        });
    }

    // Create static grid using PixiJS Graphics
    createPixiGrid() {
        this.gridGraphics = new PIXI.Graphics();
        this.gridGraphics.setStrokeStyle({ width: 1, color: 0xFFFFFF, alpha: 0.1 });

        for (let r = 0; r < CONFIG.GRID.ROWS; r++) {
            for (let c = 0; c < CONFIG.GRID.COLS; c++) {
                const x = CONFIG.GRID.START_X + c * CONFIG.GRID.CELL_WIDTH;
                const y = CONFIG.GRID.START_Y + r * CONFIG.GRID.CELL_HEIGHT;
                this.gridGraphics.rect(x, y, CONFIG.GRID.CELL_WIDTH, CONFIG.GRID.CELL_HEIGHT);
                this.gridGraphics.stroke();
            }
        }

        this.gridContainer.addChild(this.gridGraphics);
    }

    createDigitalRain(x, y) {
        if (!this.pixiReady) return;

        for (let i = 0; i < 10; i++) {
            const val = Math.random() > 0.5 ? "1" : "0";
            const style = new PIXI.TextStyle({
                fontFamily: 'monospace',
                fontSize: 16,
                fill: 0x00FF00, // Matrix Green
                dropShadow: true,
                dropShadowColor: 0x003300,
                dropShadowBlur: 4,
            });
            const text = new PIXI.Text({ text: val, style: style });
            text.position.set(x + (Math.random() - 0.5) * 40, y);
            text.alpha = 0;

            this.vfxContainer.addChild(text);

            this.pixiVisualEffects.push({
                type: 'digital_rain',
                displayObject: text,
                life: 0,
                maxLife: 1.5,
                vy: -30 - Math.random() * 50,
                delay: i * 0.1, // Staggered
                startX: text.x,
                startY: y
            });
        }
    }

    // PixiJS Entity Rendering
    updatePixiEntities() {
        if (!this.pixiReady) return;

        // Track existing entities to remove stale sprites
        const currentEntities = new Set();

        // Render Units
        this.state.units.forEach(unit => {
            currentEntities.add(unit);
            this.renderPixiEntity(unit, 'unit');
        });

        // Render Enemies
        this.state.enemies.forEach(enemy => {
            currentEntities.add(enemy);
            this.renderPixiEntity(enemy, 'enemy');
        });

        // Cleanup removed entities
        this.entitySprites.forEach((spriteData, entity) => {
            if (!currentEntities.has(entity)) {
                this.entityContainer.removeChild(spriteData.container);
                spriteData.container.destroy({ children: true });
                this.entitySprites.delete(entity);
            }
        });

        // Render Projectiles
        this.updatePixiProjectiles();

        // Render Particles
        this.updatePixiParticles();
    }

    renderPixiEntity(entity, type) {
        let spriteData = this.entitySprites.get(entity);

        if (!spriteData) {
            // Create new sprite container
            const container = new PIXI.Container();

            // Aura graphics (drawn behind sprite)
            const aura = new PIXI.Graphics();

            const sprite = new PIXI.Sprite();
            sprite.anchor.set(0, 0);

            // HP bar background
            const hpBg = new PIXI.Graphics();
            // HP bar foreground
            const hpBar = new PIXI.Graphics();

            container.addChild(aura); // First (behind)
            container.addChild(sprite);
            container.addChild(hpBg);
            container.addChild(hpBar);

            this.entityContainer.addChild(container);

            spriteData = { container, sprite, hpBg, hpBar, aura, lastHp: entity.hp };
            this.entitySprites.set(entity, spriteData);
        }

        const { container, sprite, hpBg, hpBar, aura } = spriteData;

        // Update texture if needed
        const imagePath = entity.imagePath || entity.stats?.image;
        if (imagePath && this.textures[imagePath]) {
            if (sprite.texture !== this.textures[imagePath]) {
                sprite.texture = this.textures[imagePath];
            }
        } else {
            // Fallback: draw colored rectangle
            sprite.texture = PIXI.Texture.WHITE;
            sprite.tint = entity.stats?.color ? this.parseColorToHex(entity.stats.color) : 0x888888;
        }

        // Update position and size
        sprite.x = entity.x;
        sprite.y = entity.y;
        sprite.width = entity.width;
        sprite.height = entity.height;

        // Deployment Overrides
        if (entity.deployTimer > 0) {
            sprite.tint = 0x50FF50; // Matrix Green
            sprite.alpha = Math.min(1, 1.2 - (entity.deployTimer / 0.6));
            // Glitch position
            sprite.x = entity.x + (Math.random() - 0.5) * 4;
        } else {
            sprite.alpha = 1;

            // Damage flash effect (invert filter)
            if (entity.glitchTimer && entity.glitchTimer > 0) {
                sprite.tint = 0xFFFFFF ^ (sprite.tint || 0xFFFFFF); // Invert
            } else if (imagePath && this.textures[imagePath]) {
                sprite.tint = 0xFFFFFF; // Reset tint
            }
        }

        // HP Bar
        const hpPct = entity.hp / entity.maxHp;
        const barWidth = entity.width;
        const barHeight = type === 'unit' ? 6 : 4;
        const barY = -barHeight - 4;

        hpBg.clear();
        hpBg.rect(entity.x, entity.y + barY, barWidth, barHeight);
        hpBg.fill(0x333333);

        hpBar.clear();
        const hpColor = type === 'unit'
            ? (hpPct > 0.5 ? 0x00FF00 : 0xFF0000)
            : (hpPct > 0.5 ? 0xFF0000 : 0x880000);
        hpBar.rect(entity.x, entity.y + barY, barWidth * hpPct, barHeight);
        hpBar.fill(hpColor);

        // Aura VFX (Awakening / Speed Buff) - Units only
        aura.clear();
        if (type === 'unit' && entity.buffs && entity.buffs.some(b => b.type === 'buff_speed')) {
            const cx = entity.x + entity.width / 2;
            const cy = entity.y + entity.height / 2;
            const time = Date.now();

            // 1. Base Shockwave (Ground Ellipse)
            const basePulse = (Math.sin(time / 100) + 1) * 0.5; // 0 to 1
            aura.ellipse(cx, cy + entity.height / 2, entity.width * 0.4, entity.height * 0.2);
            aura.fill({ color: 0xFFD700, alpha: 0.3 + basePulse * 0.2 });

            // 2. Rising Energy Spikes (Saiyan Style)
            // Generate 5 oscillating spikes
            for (let i = 0; i < 5; i++) {
                // Create a cycling progress 0 -> 1 based on time
                // Staggered by 'i'
                const cycleDuration = 600; // ms
                const progress = ((time + i * (cycleDuration / 3)) % cycleDuration) / cycleDuration;

                const spikeH = entity.height * (1.5 + Math.random() * 0.5); // Taller than unit
                const spikeW = entity.width * (0.4 - progress * 0.4); // Tapering width
                const yBase = cy + entity.height / 2;
                const yTip = yBase - (progress * spikeH);

                const alpha = (1 - progress) * 0.8; // Fade out as it rises
                const xShake = (Math.sin(time / 50 + i) * 5); // Wavy motion

                // Draw Outer Flame (Gold)
                aura.beginPath();
                aura.moveTo(cx - spikeW + xShake, yBase); // Bottom Left (wider)
                aura.lineTo(cx + xShake, yTip);           // Tip
                aura.lineTo(cx + spikeW + xShake, yBase); // Bottom Right
                aura.fill({ color: 0xFFD700, alpha: alpha });

                // Draw Inner Core (White/Yellow) - smaller/brighter
                if (progress < 0.5) {
                    aura.beginPath();
                    aura.moveTo(cx - spikeW * 0.5 + xShake, yBase);
                    aura.lineTo(cx + xShake, yTip + 20);
                    aura.lineTo(cx + spikeW * 0.5 + xShake, yBase);
                    aura.fill({ color: 0xFFFFFF, alpha: alpha });
                }
            }
        }

        // Interaction Highlight (Buff / Recycle)
        if (this.state.hoveredGridPos &&
            this.state.hoveredGridPos.row === entity.row &&
            this.state.hoveredGridPos.col === entity.col) {

            const isCardSelected = this.state.selectedCardIndex !== -1;

            // Interaction Highlight stroke
            // Recycle (Red) if no card selected, Buff (Green) if card selected
            const color = isCardSelected ? 0x00FF00 : 0xFF0000;

            aura.setStrokeStyle({ width: 2, color: color, alpha: 1.0 });
            aura.rect(entity.x - 2, entity.y - 2, entity.width + 4, entity.height + 4);
            aura.stroke();
        }

        spriteData.lastHp = entity.hp;
    }

    updatePixiProjectiles() {
        const currentProjectiles = new Set();

        this.state.projectiles.forEach(proj => {
            currentProjectiles.add(proj);

            let sprite = this.projectileSprites.get(proj);
            if (!sprite) {
                sprite = new PIXI.Graphics();
                this.projectileContainer.addChild(sprite);
                this.projectileSprites.set(proj, sprite);
            }

            // Draw projectile
            sprite.clear();
            sprite.circle(proj.x, proj.y, 5);
            const color = this.parseColorToHex(proj.color);
            sprite.fill(color);
        });

        // Cleanup dead projectiles
        this.projectileSprites.forEach((sprite, proj) => {
            if (!currentProjectiles.has(proj)) {
                this.projectileContainer.removeChild(sprite);
                sprite.destroy();
                this.projectileSprites.delete(proj);
            }
        });
    }

    updatePixiParticles() {
        // Clear old particle graphics
        this.particleContainer.removeChildren();

        this.state.particles.forEach(particle => {
            if (particle.dead) return;

            const g = new PIXI.Graphics();
            const alpha = particle.life / particle.maxLife;
            const color = this.parseColorToHex(particle.color);

            g.circle(particle.x, particle.y, 3 * alpha); // Shrink over time
            g.fill({ color: color, alpha: alpha });
            this.particleContainer.addChild(g);
        });
    }

    parseColorToHex(colorStr) {
        if (typeof colorStr === 'number') return colorStr;
        if (!colorStr) return 0xFFFFFF;

        // Handle #RRGGBB format
        if (colorStr.startsWith('#')) {
            return parseInt(colorStr.slice(1), 16);
        }

        // Handle rgba() format
        const rgbaMatch = colorStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (rgbaMatch) {
            const r = parseInt(rgbaMatch[1]);
            const g = parseInt(rgbaMatch[2]);
            const b = parseInt(rgbaMatch[3]);
            return (r << 16) | (g << 8) | b;
        }

        // Handle common color names
        const colorMap = {
            'red': 0xFF0000, 'green': 0x00FF00, 'blue': 0x0000FF,
            'white': 0xFFFFFF, 'black': 0x000000, 'yellow': 0xFFFF00,
            'orange': 0xFFA500, 'purple': 0x800080, 'pink': 0xFFC0CB,
            'cyan': 0x00FFFF, 'gray': 0x808080, 'grey': 0x808080
        };
        return colorMap[colorStr.toLowerCase()] || 0xFFFFFF;
    }


    init() {
        // Load Assets (Legacy Canvas Images)
        this.loadAssets();

        // Initialize Deck Once
        this.state.deck = this.createDeck();
        this.state.discardPile = [];
        this.fillHand();

        // Setup UI
        UI.setup({
            onCardSelect: (index) => this.selectCard(index),
            onCanvasClick: (data) => this.handleGridClick(data),
            onCanvasHover: (pos) => this.handleGridHover(pos)
        });

        this.state.hoveredGridPos = null;
        this.state.gameActive = true;
        this.state.timeRemaining = CONFIG.LEVEL.TOTAL_TIME;

        requestAnimationFrame((t) => this.loop(t));
    }

    // Legacy Canvas Image Loading
    loadAssets() {
        const toLoad = [];
        // Units
        Object.values(CONFIG.UNITS).forEach(u => {
            if (u.image) toLoad.push(u.image);
        });
        // Cards (Spells)
        Object.values(CONFIG.CARDS).forEach(c => {
            if (c.image) toLoad.push(c.image);
        });
        // Enemies
        Object.values(CONFIG.ENEMIES).forEach(e => {
            if (e.image) toLoad.push(e.image);
        });

        const uniquePaths = [...new Set(toLoad)];
        uniquePaths.forEach(path => {
            const img = new Image();
            img.src = path;
            this.images[path] = img;
        });
    }

    // PixiJS Texture Loading
    async loadAssetsPixi() {
        this.textures = {};
        const toLoad = [];

        // Collect all image paths
        Object.values(CONFIG.UNITS).forEach(u => {
            if (u.image) toLoad.push(u.image);
        });
        Object.values(CONFIG.CARDS).forEach(c => {
            if (c.image) toLoad.push(c.image);
        });
        Object.values(CONFIG.ENEMIES).forEach(e => {
            if (e.image) toLoad.push(e.image);
        });

        const uniquePaths = [...new Set(toLoad)];

        // Add to PIXI.Assets bundle
        const bundle = {};
        uniquePaths.forEach(path => {
            bundle[path] = path;
        });

        PIXI.Assets.addBundle('game-assets', bundle);
        const loadedTextures = await PIXI.Assets.loadBundle('game-assets');

        // Store references
        Object.keys(loadedTextures).forEach(key => {
            this.textures[key] = loadedTextures[key];
        });

        console.log(`[PixiJS] Loaded ${Object.keys(this.textures).length} textures.`);
    }


    createDeck() {
        let deck = [];
        Object.values(CONFIG.CARDS).forEach(cardConf => {
            for (let i = 0; i < cardConf.count; i++) {
                deck.push({ ...cardConf });
            }
        });
        // Shuffle (Fisher-Yates)
        for (let i = deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [deck[i], deck[j]] = [deck[j], deck[i]];
        }
        return deck;
    }

    fillHand() {
        while (this.state.hand.length < CONFIG.PLAYER.MAX_HAND_SIZE) {
            // Check if we can draw
            if (this.state.deck.length === 0 && this.state.discardPile.length === 0) break;
            this.addCardToHand();
        }
        UI.renderHand(this.state.hand, this.state.selectedCardIndex);
    }

    addCardToHand() {
        if (this.state.hand.length >= CONFIG.PLAYER.MAX_HAND_SIZE) return;

        // If deck empty, reshuffle discard
        if (this.state.deck.length === 0) {
            if (this.state.discardPile.length > 0) {
                console.log("Reshuffling Discard Pile...");
                this.state.deck = [...this.state.discardPile];
                this.state.discardPile = [];
                // Shuffle
                for (let i = this.state.deck.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [this.state.deck[i], this.state.deck[j]] = [this.state.deck[j], this.state.deck[i]];
                }
            } else {
                return; // Nothing to draw
            }
        }

        if (this.state.deck.length > 0) {
            this.state.hand.push(this.state.deck.pop());
            UI.renderHand(this.state.hand, this.state.selectedCardIndex);
        }
    }

    selectCard(index) {
        // Check Cooldown
        if (index !== -1) {
            const card = this.state.hand[index];
            if (card.cooldown && card.cooldown > 0) return; // Cannot select cooldowned card
        }

        if (this.state.selectedCardIndex === index) {
            this.state.selectedCardIndex = -1; // Deselect
        } else {
            this.state.selectedCardIndex = index;
        }
        UI.renderHand(this.state.hand, this.state.selectedCardIndex);
    }

    handleGridClick({ row, col, isRightClick }) {
        if (!this.state.gameActive) return;

        const cardIndex = this.state.selectedCardIndex;

        // --- Right Click Logic (Cancel / Recycle) ---
        if (isRightClick) {
            // Priority 1: Cancel Selection
            if (cardIndex !== -1) {
                this.selectCard(-1);
                return;
            }

            // Priority 2: Recycle Unit (if clicked on unit)
            const unitIndex = this.state.units.findIndex(u => u.row === row && u.col === col);
            if (unitIndex !== -1) {
                const u = this.state.units[unitIndex];
                this.state.mp = Math.min(this.state.mp + u.stats.cost * 0.5, this.state.maxMp);
                this.state.units.splice(unitIndex, 1);

                // Recycle Logic
                let cardData = u.sourceCard;
                if (!cardData) {
                    const cardId = Object.values(CONFIG.CARDS).find(c => c.unitId === u.type || c.type === 'unit' && c.unitId === u.type)?.id;
                    if (cardId) cardData = Object.values(CONFIG.CARDS).find(c => c.id === cardId);
                }

                if (cardData) {
                    // Recycle Death Effect
                    const deathResult = u.onDeath(this.state.enemies);
                    if (deathResult && deathResult.type === 'explosion') {
                        // VFX
                        for (let i = 0; i < 15; i++) {
                            this.state.particles.push(new Particle(deathResult.x, deathResult.y, deathResult.color));
                        }
                        this.createPixiVisualEffect(deathResult.x, deathResult.y, 'expanding_circle', {
                            color: 0xFF4500, alpha: 0.6, maxRadius: 100, duration: 0.4, glow: true
                        });
                    }

                    // Return to Hand
                    this.state.hand.push({ ...cardData, cooldown: 2.0 });
                    UI.renderHand(this.state.hand, this.state.selectedCardIndex);
                }
            }
            return;
        }

        // --- Left Click Logic (Use Card Only) ---
        // If no card selected, LEFT CLICK DOES NOTHING on units now (preventing accidental recycle)
        if (cardIndex === -1) return;

        const existingUnitIndex = this.state.units.findIndex(u => u.row === row && u.col === col);
        const card = this.state.hand[cardIndex];

        if (card.cooldown && card.cooldown > 0) {
            this.selectCard(-1);
            return;
        }

        let cost = 0;
        let success = false;

        if (card.type === 'unit') {
            const unitStats = CONFIG.UNITS[card.unitId];
            cost = unitStats.cost;
            if (this.state.mp >= cost) {
                if (existingUnitIndex === -1) {
                    this.state.units.push(new Unit(row, col, card.unitId, unitStats, card));

                    // VFX
                    const gx = CONFIG.GRID.START_X + col * CONFIG.GRID.CELL_WIDTH + CONFIG.GRID.CELL_WIDTH / 2;
                    const gy = CONFIG.GRID.START_Y + row * CONFIG.GRID.CELL_HEIGHT;
                    this.createPixiVisualEffect(gx, gy, 'deploy_scan', {
                        maxRadius: CONFIG.GRID.CELL_HEIGHT, radius: CONFIG.GRID.CELL_WIDTH / 2, duration: 0.6
                    });
                    success = true;
                }
            }
        } else if (card.type === 'spell') {
            cost = card.cost;
            if (this.state.mp >= cost) {
                if (card.id === 'c_awakening') {
                    if (existingUnitIndex !== -1) {
                        const target = this.state.units[existingUnitIndex];
                        const duration = (target.type === 'zashiki') ? 8 : 4;
                        target.buffs.push({ type: 'buff_speed', expire: this.state.timeRemaining - duration });
                        success = true;
                    }
                } else if (card.id === 'c_eclipse') {
                    // AOE Damage
                    const targets = this.state.enemies.filter(e => Math.floor(e.col + 0.5) === col && e.row === row);
                    // Always trigger VFX
                    const gx = CONFIG.GRID.START_X + col * CONFIG.GRID.CELL_WIDTH + CONFIG.GRID.CELL_WIDTH / 2;
                    const gy = CONFIG.GRID.START_Y + row * CONFIG.GRID.CELL_HEIGHT + CONFIG.GRID.CELL_HEIGHT / 2;
                    this.createPixiVisualEffect(gx, gy, 'expanding_circle', { color: 0x1a0a30, alpha: 0.8, maxRadius: 80, duration: 0.6, glow: true });

                    if (targets.length > 0) {
                        targets.forEach(e => {
                            e.takeDamage(card.amount);
                            this.state.particles.push(new Particle(e.x + e.width / 2, e.y + e.height / 2, '#F00'));
                            this.createFloatingText(e.x + e.width / 2, e.y, `-${card.amount}`, 0xFF0000);
                        });
                        this.shake(6, 0.4);
                        success = true;
                    } else {
                        // Allow missing for spells? Let's say yes for now, consumes MP?
                        // Actually, if it misses, maybe don't consume MP? 
                        // Current logic: If targets.length == 0, success = true (was in original code to consume MP).
                        // Let's keep it consistent: AOE spells can be cast on empty ground.
                        success = true;
                    }
                } else if (card.id === 'c_data_sync') {
                    for (let i = 0; i < 2; i++) this.addCardToHand();
                    const gx = CONFIG.GRID.START_X + CONFIG.GRID.COLS * CONFIG.GRID.CELL_WIDTH / 2;
                    const gy = CONFIG.GRID.START_Y + CONFIG.GRID.ROWS * CONFIG.GRID.CELL_HEIGHT;
                    this.createDigitalRain(gx, gy);
                    success = true;
                }
            }
        }

        if (success) {
            this.state.mp -= cost;
            this.state.hand.splice(cardIndex, 1);
            if (card.type === 'spell') this.state.discardPile.push(card);
            this.selectCard(-1);
            UI.renderHand(this.state.hand, this.state.selectedCardIndex);
        }
    }

    handleGridHover(pos) {
        this.state.hoveredGridPos = pos;

        // Update Cursor
        const canvas = this.canvas;
        if (!pos) {
            canvas.style.cursor = 'default';
            return;
        }

        const isCardSelected = this.state.selectedCardIndex !== -1;
        const unitIndex = this.state.units.findIndex(u => u.row === pos.row && u.col === pos.col);
        const hasUnit = unitIndex !== -1;

        if (isCardSelected) {
            // If dragging/targeting
            canvas.style.cursor = 'crosshair';
        } else if (hasUnit) {
            // If hovering unit (potential Recycle)
            canvas.style.cursor = 'pointer'; // Or 'alias' or custom
        } else {
            canvas.style.cursor = 'default';
        }
    }

    loop(timestamp) {
        if (!this.lastTime) this.lastTime = timestamp;
        const dt = (timestamp - this.lastTime) / 1000;
        this.lastTime = timestamp;

        if (this.state.gameActive) {
            this.update(dt);
            this.draw();
        }

        requestAnimationFrame((t) => this.loop(t));
    }

    update(dt) {
        // 1. Time
        this.state.timeRemaining -= dt;
        if (this.state.timeRemaining <= 0) {
            this.state.timeRemaining = 0;
            if (this.state.baseHp > 0) {
                this.endGame(true);
                return;
            }
        }

        // Hand Cooldowns
        let handChanged = false;
        this.state.hand.forEach(c => {
            if (c.cooldown && c.cooldown > 0) {
                c.cooldown -= dt;
                if (c.cooldown < 0) c.cooldown = 0;
                handChanged = true;
            }
        });
        if (handChanged) {
            UI.renderHand(this.state.hand, this.state.selectedCardIndex);
        }

        // 2. Systems
        this.state.mpTimer += dt;
        if (this.state.mpTimer >= 1) {
            let mpGain = CONFIG.PLAYER.MP_REGEN;
            // Check MP Boost units (Zashiki)
            const boostGain = this.state.units
                .filter(u => u.stats.effect === 'mp_regen_boost')
                .reduce((sum, u) => sum + (u.speedMult || 1), 0);
            mpGain += boostGain;

            this.state.mp = Math.min(this.state.mp + mpGain, this.state.maxMp);
            this.state.mpTimer = 0;
        }

        this.state.drawTimer += dt;
        // Check Draw Boost (Zashiki)
        const hasDrawBoost = this.state.units.some(u => u.type === 'zashiki');
        const interval = CONFIG.PLAYER.DRAW_INTERVAL - (hasDrawBoost ? 0.5 : 0);

        if (this.state.drawTimer >= interval) {
            this.addCardToHand();
            this.state.drawTimer = 0;
        }

        this.updateSpawning(dt);

        // 3. Entity Updates
        // Enemies
        this.state.enemies.forEach(e => e.update(dt, this.state.units));
        this.state.enemies = this.state.enemies.filter(e => !e.dead);

        this.state.enemies.forEach(e => {
            if (e.col <= -1) {
                e.dead = true;
                this.state.baseHp -= 1;
                this.createFloatingText(e.x, e.y, "-1 HP", 0xFF0000);
                this.shake(8, 0.4); // Heavy shake
                if (this.state.baseHp <= 0) {
                    this.state.baseHp = 0;
                    this.endGame(false);
                }
            }
        });
        this.state.enemies = this.state.enemies.filter(e => !e.dead);

        // Units
        this.state.units.forEach(u => {
            const result = u.update(dt, this.state.enemies, this.state.timeRemaining);
            // Handle Visual Effects
            if (result) {
                if (result.type === 'projectile') {
                    this.state.projectiles.push(result.projectile);
                } else if (result.type === 'melee_hit') {
                    // Floating text for melee
                    if (result.amount !== undefined && result.target) {
                        this.createFloatingText(result.target.x + result.target.width / 2, result.target.y, `-${result.amount}`, 0xFFFFFF);
                    }
                    // Spawn particles
                    for (let i = 0; i < 5; i++) {
                        this.state.particles.push(new Particle(result.x, result.y, result.color));
                    }
                }
            }
            // Logic for Death -> Discard
            if (u.dead) {
                const deathResult = u.onDeath(this.state.enemies);
                if (deathResult && deathResult.type === 'explosion') {
                    for (let i = 0; i < 15; i++) {
                        this.state.particles.push(new Particle(deathResult.x, deathResult.y, deathResult.color));
                    }
                    // Add Shockwave VFX - PixiJS
                    this.createPixiVisualEffect(deathResult.x, deathResult.y, 'expanding_circle', {
                        color: 0xFF4500,
                        alpha: 0.6,
                        maxRadius: 100,
                        glow: true
                    });

                    // Explosion floating text
                    if (deathResult.targets && deathResult.damage) {
                        deathResult.targets.forEach(t => {
                            this.createFloatingText(t.x + t.width / 2, t.y, `-${deathResult.damage}`, 0xFFA500);
                        });
                    }
                    this.shake(3, 0.2);
                }

                // If unit had a source card, move to discard pile
                if (u.sourceCard) {
                    this.state.discardPile.push(u.sourceCard);
                }
            }
        });
        this.state.units = this.state.units.filter(u => !u.dead);

        // Projectiles
        this.state.projectiles.forEach(p => {
            const hit = p.update(dt);

            // Trail Effect
            if (Math.random() < 0.5) {
                this.state.particles.push(new Particle(p.x, p.y, p.color));
            }

            if (hit && hit.type === 'hit') {
                // Floating text
                if (hit.damageResult) {
                    const txt = hit.damageResult.type === 'blocked' ? "BLOCK" : `-${hit.damageResult.amount}`;
                    const col = hit.damageResult.type === 'blocked' ? 0xCCCCCC : 0xFFFFFF;
                    this.createFloatingText(hit.x, hit.y - 20, txt, col);
                }

                // Spawn hit particles
                for (let i = 0; i < 3; i++) {
                    this.state.particles.push(new Particle(hit.x, hit.y, p.color));
                }
            }
        });
        this.state.projectiles = this.state.projectiles.filter(p => !p.dead && !p.hit);

        // Particles
        this.state.particles.forEach(p => p.update(dt));
        this.state.particles = this.state.particles.filter(p => !p.dead);

        // Visual Effects (PixiJS only)
        this.updatePixiVisualEffects(dt);

        // PixiJS Entity Rendering
        this.updatePixiEntities();

        // UI Update
        UI.updateHUD(this.state);
    }

    updateSpawning(dt) {
        const timePassed = CONFIG.LEVEL.TOTAL_TIME - this.state.timeRemaining;
        const currentStage = CONFIG.LEVEL.STAGES.find(s => timePassed >= s.start && timePassed < s.end);
        if (currentStage) {
            this.state.stageName = currentStage.name;
            this.state.spawnTimer += dt;
            if (this.state.spawnTimer >= currentStage.spawnInterval) {
                this.spawnEnemy(currentStage);
                this.state.spawnTimer = 0;
            }
        }
    }

    spawnEnemy(stageConfig) {
        const lanesToSpawn = [];
        const lanes = [0, 1, 2];
        for (let i = 0; i < stageConfig.concurrentLanes; i++) {
            if (lanes.length === 0) break;
            const idx = Math.floor(Math.random() * lanes.length);
            lanesToSpawn.push(lanes[idx]);
            lanes.splice(idx, 1);
        }

        lanesToSpawn.forEach(row => {
            const typeKey = stageConfig.enemies[Math.floor(Math.random() * stageConfig.enemies.length)];
            const stats = CONFIG.ENEMIES[typeKey];
            this.state.enemies.push(new Enemy(row, typeKey, stats));
        });
    }

    draw() {
        // Clear Canvas (acts as transparent background layer)
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        // All rendering now handled by PixiJS layer
    }

    endGame(victory) {
        this.state.gameActive = false;
        this.state.victory = victory;
        const rank = (victory && this.state.baseHp === CONFIG.PLAYER.MAX_HP) ? 'S' : 'A';
        UI.showGameOver(victory, rank);
    }
}

window.onload = () => {
    new Game();
};
