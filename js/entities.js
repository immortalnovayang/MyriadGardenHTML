import { CONFIG } from './configs.js';

class Entity {
    constructor(row, col, stats) {
        this.row = row;
        this.col = col; // For units, integer grid index. For enemies, float position.
        this.stats = { ...stats };
        this.hp = this.stats.hp;
        this.maxHp = this.stats.hp;
        this.dead = false;

        // Visual
        this.x = CONFIG.GRID.START_X + col * CONFIG.GRID.CELL_WIDTH;
        this.y = CONFIG.GRID.START_Y + row * CONFIG.GRID.CELL_HEIGHT;
        this.width = CONFIG.GRID.CELL_WIDTH - 4;
        this.height = CONFIG.GRID.CELL_HEIGHT - 4;
    }

    draw(ctx) {
        // Placeholder simple draw, should be overridden
    }

    takeDamage(amount) {
        this.hp -= amount;
        if (this.hp <= 0) {
            this.hp = 0;
            this.dead = true;
        }
    }
}

// Visual Entities
export class Projectile extends Entity {
    constructor(x, y, target, stats) {
        super(0, 0, stats);
        this.x = x;
        this.y = y;
        this.target = target;
        this.speed = 400; // px per second
        this.hit = false;
        this.damage = stats.atk;
        this.color = stats.color;
    }

    update(dt) {
        if (this.hit || this.dead) return;

        // Target Dead check? 
        if (this.target.dead) {
            this.dead = true; // Dissipate if target gone
            return;
        }

        const dx = (this.target.x + this.target.width / 2) - this.x;
        const dy = (this.target.y + this.target.height / 2) - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < 10) {
            this.hit = true;
            this.dead = true;
            const damageResult = this.target.takeDamage(this.damage);
            return { type: 'hit', x: this.x, y: this.y, damageResult };
        }

        const moveDist = this.speed * dt;
        this.x += (dx / dist) * moveDist;
        this.y += (dy / dist) * moveDist;
    }

    draw(ctx) {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, 5, 0, Math.PI * 2);
        ctx.fill();
    }
}

export class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.color = color || '#fff';
        this.life = 0.3; // seconds
        this.maxLife = 0.3;
        this.vx = (Math.random() - 0.5) * 100;
        this.vy = (Math.random() - 0.5) * 100;
        this.dead = false;
    }
    update(dt) {
        this.life -= dt;
        if (this.life <= 0) this.dead = true;
        this.x += this.vx * dt;
        this.y += this.vy * dt;
    }
    draw(ctx) {
        ctx.globalAlpha = this.life / this.maxLife;
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x, this.y, 4, 4);
        ctx.globalAlpha = 1.0;
    }
}

// Visual Entities 
// ... Projectile ... Particle ...

export class VisualEffect {
    constructor(x, y, type, options = {}) {
        this.x = x;
        this.y = y;
        this.type = type; // 'expanding_circle'
        this.life = 0;
        this.maxLife = options.duration || 0.5;
        this.radius = 0;
        this.maxRadius = options.maxRadius || 60;
        this.color = options.color || 'rgba(0, 0, 0, 0.5)';
        this.dead = false;
    }

    update(dt) {
        this.life += dt;
        if (this.life >= this.maxLife) {
            this.life = this.maxLife;
            this.dead = true;
        }
        const progress = this.life / this.maxLife;

        if (this.type === 'expanding_circle') {
            this.radius = this.maxRadius * Math.sin(progress * Math.PI / 2); // Ease out
        }
    }

    draw(ctx) {
        if (this.type === 'expanding_circle') {
            ctx.save();
            ctx.globalAlpha = 1 - (this.life / this.maxLife);
            ctx.fillStyle = this.color;
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }
}

export class Unit extends Entity {
    constructor(row, col, type, stats, sourceCard) {
        super(row, col, stats);
        this.type = type;
        this.sourceCard = sourceCard; // Store original card for recycling/death
        this.cd = 0;
        // Units serve as blockade, their x/y is fixed to grid
        this.x = CONFIG.GRID.START_X + col * CONFIG.GRID.CELL_WIDTH + 2;
        this.y = CONFIG.GRID.START_Y + row * CONFIG.GRID.CELL_HEIGHT + 2;
        this.buffs = [];
        this.x = CONFIG.GRID.START_X + col * CONFIG.GRID.CELL_WIDTH + 2;
        this.y = CONFIG.GRID.START_Y + row * CONFIG.GRID.CELL_HEIGHT + 2;
        this.buffs = [];
        this.imagePath = stats.image; // Store image path
        this.deployTimer = 0.6; // 0.6s deployment animation
    }

    takeDamage(amount) {
        // Shield Block Logic (Ashigaru)
        if (this.stats.effect === 'shield_block') {
            if (Math.random() < 0.2) {
                // Blocked!
                return { type: 'blocked', amount: 0 };
            }
        }
        super.takeDamage(amount);
        return { type: 'hit', amount: amount };
    }

    update(dt, enemies, time) {
        // Deploy Timer
        if (this.deployTimer > 0) {
            this.deployTimer -= dt;
            if (this.deployTimer < 0) this.deployTimer = 0;
            return null; // Cannot act while deploying
        }

        // Buff handling
        this.buffs = this.buffs.filter(b => b.expire < time);
        const speedMult = this.buffs.some(b => b.type === 'buff_speed') ? 2 : 1;
        this.speedMult = speedMult; // Store for external access (e.g. game loop)

        // Resource generation
        if (this.stats.effect === 'mp_regen') {
            // Handled by Game loop usually
        }

        // Attack Logic if has ATK
        if (this.stats.atk > 0) {
            this.cd -= dt * speedMult;
            if (this.cd <= 0) {
                // Find nearest enemy in the SAME ROW, within range.
                const targets = enemies.filter(e =>
                    e.row === this.row &&
                    e.col >= this.col && // In front (or same tile)
                    e.col <= this.col + this.stats.range // Within range
                );

                if (targets.length > 0) {
                    // Attack the closest one
                    targets.sort((a, b) => a.col - b.col);
                    const target = targets[0];

                    this.cd = 1; // 1 second base attack interval

                    // Visual effect trigger
                    if (this.stats.range > 1) {
                        // Projectile
                        return {
                            type: 'projectile',
                            projectile: new Projectile(this.x + this.width / 2, this.y + this.height / 2, target, this.stats)
                        };
                    } else {
                        // Instant Hit (Melee)
                        // Note: Damage application moved to Game loop or returned here? 
                        // Currently Game loop handles projectile, but Unit.update handles melee hit return?
                        // Actually logic in game.js handles the 'melee_hit' return.
                        // We shouldn't apply damage HERE if we want to bubble it up, 
                        // BUT standard is Unit.update returns "intent".

                        target.takeDamage(this.stats.atk); // Direct application for simplicity

                        return {
                            type: 'melee_hit',
                            x: target.x + target.width / 2,
                            y: target.y + target.height / 2,
                            color: '#fff',
                            target: target,  // Pass target to get position for text
                            amount: this.stats.atk // Pass amount
                        };
                    }
                }
            }
        }
        return null;
    }

    onDeath(enemies) {
        if (this.stats.effect === 'death_explosion') {
            const range = 1.5; // About 1 grid cell radius
            const damage = 30;
            const targets = enemies.filter(e => {
                const dx = e.col - this.col;
                const dy = e.row - this.row;
                const dist = Math.sqrt(dx * dx + dy * dy);
                return dist <= range;
            });

            targets.forEach(t => t.takeDamage(damage));

            return {
                type: 'explosion',
                x: this.x + this.width / 2,
                y: this.y + this.height / 2,
                color: '#FF4500',
                targets: targets,
                damage: damage
            };
        }
        return null;
    }

    draw(ctx, images) {
        // Legacy Draw
    }
}

export class Enemy extends Entity {
    constructor(row, type, stats) {
        // Spawn at the right edge
        super(row, CONFIG.GRID.COLS, stats);
        this.type = type;
        this.x = CONFIG.GRID.START_X + CONFIG.GRID.COLS * CONFIG.GRID.CELL_WIDTH;
        this.y = CONFIG.GRID.START_Y + row * CONFIG.GRID.CELL_HEIGHT + 10;
        this.width = CONFIG.GRID.CELL_WIDTH - 20; // Smaller than grid
        this.height = CONFIG.GRID.CELL_HEIGHT - 20;

        this.attackCd = 0;
        this.blocked = false; // Is blocked by a unit?
        this.imagePath = stats.image;
        this.glitchTimer = 0;
    }

    takeDamage(amount) {
        super.takeDamage(amount);
        this.glitchTimer = 0.1; // Flash for 0.1s
        return { type: 'hit', amount: amount };
    }

    update(dt, units) {
        this.cd -= dt; // Not really used but inherited

        // Move logic
        const currentGridCol = Math.floor(this.col + 0.2);

        // Find if there is a blocking unit in this cell
        const blocker = units.find(u => u.row === this.row && u.col === currentGridCol);

        if (blocker) {
            // Attack the blocker
            this.blocked = true;
            if (this.attackCd <= 0) {
                blocker.takeDamage(this.stats.atk);
                this.attackCd = 1; // 1 sec attack interval
                // Return hit effect for enemy?
            }
        } else {
            // Move
            this.blocked = false;
            this.col -= this.stats.speed * dt;
            this.x = CONFIG.GRID.START_X + this.col * CONFIG.GRID.CELL_WIDTH + 10;
        }

        // Special Range logic for 'signal_banshee'
        if (this.type === 'signal_banshee' && this.blocked) {
            if (this.attackCd <= 0.1) { // When attacking
                const backUnit = units.find(u => u.row === this.row && u.col === currentGridCol - 1);
                if (backUnit) backUnit.takeDamage(this.stats.atk);
            }
        }

        if (this.attackCd > 0) this.attackCd -= dt;
        if (this.glitchTimer > 0) this.glitchTimer -= dt;
    }

    draw(ctx, images) {
        let drawn = false;

        if (this.glitchTimer > 0) {
            ctx.filter = 'invert(1)';
        }

        if (images && this.imagePath && images[this.imagePath]) {
            const img = images[this.imagePath];
            if (img.complete) {
                ctx.drawImage(img, this.x, this.y, this.width, this.height);
                drawn = true;
            }
        }

        if (!drawn) {
            ctx.fillStyle = this.stats.color;
            ctx.fillRect(this.x, this.y, this.width, this.height);

            // Abbr
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 16px Arial';
            ctx.textAlign = 'center';
            ctx.fillText(this.stats.abbr || 'E', this.x + this.width / 2, this.y + this.height / 2 + 5);
        }

        if (this.glitchTimer > 0) {
            ctx.filter = 'none';
        }

        // HP Bar
        const hpPct = this.hp / this.maxHp;
        ctx.fillStyle = '#333';
        ctx.fillRect(this.x, this.y - 8, this.width, 4);
        ctx.fillStyle = hpPct > 0.5 ? '#f00' : '#800';
        ctx.fillRect(this.x, this.y - 8, this.width * hpPct, 4);
    }
}
