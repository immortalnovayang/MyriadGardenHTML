import { CONFIG } from './configs.js';

export const UI = {
    elements: {
        stageName: document.getElementById('stage-name'),
        timer: document.getElementById('game-timer'),
        baseHp: document.getElementById('base-hp'),
        mpFill: document.getElementById('mp-fill'),
        mpCurrent: document.getElementById('mp-current'),
        mpMax: document.getElementById('mp-max'),
        deckCount: document.getElementById('deck-count'),     // NEW
        discardCount: document.getElementById('discard-count'), // NEW
        handContainer: document.getElementById('hand-container'),
        modal: document.getElementById('modal-screen'),
        modalTitle: document.getElementById('modal-title'),
        modalDesc: document.getElementById('modal-desc'),
        modalRank: document.getElementById('modal-rank')
    },

    callbacks: {
        onCardSelect: null,
        onCanvasClick: null
    },

    setup(callbacks) {
        this.callbacks = callbacks;

        // Canvas Click Listener
        const canvas = document.getElementById('game-canvas');

        // Prevent Context Menu on Right Click
        canvas.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            return false;
        });

        canvas.addEventListener('mousedown', (e) => {
            e.preventDefault(); // Prevent default selection etc
            const rect = canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;

            // Convert to Grid
            const row = Math.floor((y - CONFIG.GRID.START_Y) / CONFIG.GRID.CELL_HEIGHT);
            const col = Math.floor((x - CONFIG.GRID.START_X) / CONFIG.GRID.CELL_WIDTH);

            // Button: 0 = Left, 2 = Right
            const isRightClick = e.button === 2;

            if (row >= 0 && row < CONFIG.GRID.ROWS && col >= 0 && col < CONFIG.GRID.COLS) {
                if (this.callbacks.onCanvasClick) {
                    this.callbacks.onCanvasClick({ row, col, isRightClick });
                }
            } else if (isRightClick) {
                // Allow right click outside grid to cancel card too
                if (this.callbacks.onCanvasClick) {
                    this.callbacks.onCanvasClick({ row: -1, col: -1, isRightClick: true });
                }
            }
        });

        // Mouse Move Listener for Hover Effects
        canvas.addEventListener('mousemove', (e) => {
            const rect = canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;

            // Convert to Grid
            const row = Math.floor((y - CONFIG.GRID.START_Y) / CONFIG.GRID.CELL_HEIGHT);
            const col = Math.floor((x - CONFIG.GRID.START_X) / CONFIG.GRID.CELL_WIDTH);

            if (this.callbacks.onCanvasHover) {
                // Pass -1 if out of bounds
                if (row >= 0 && row < CONFIG.GRID.ROWS && col >= 0 && col < CONFIG.GRID.COLS) {
                    this.callbacks.onCanvasHover({ row, col });
                } else {
                    this.callbacks.onCanvasHover(null);
                }
            }
        });
    },

    updateHUD(state) {
        this.elements.stageName.innerText = state.stageName;
        this.elements.timer.innerText = Math.ceil(state.timeRemaining);
        this.elements.baseHp.innerText = state.baseHp;
        this.elements.mpCurrent.innerText = Math.floor(state.mp);
        this.elements.mpMax.innerText = state.maxMp;
        this.elements.mpFill.style.width = `${(state.mp / state.maxMp) * 100}%`;

        // Update Pile Info
        if (this.elements.deckCount) this.elements.deckCount.innerText = state.deck.length;
        if (this.elements.discardCount) this.elements.discardCount.innerText = state.discardPile.length;
    },

    renderHand(hand, selectedIndex) {
        const container = this.elements.handContainer;
        container.innerHTML = '';

        hand.forEach((card, index) => {
            const el = document.createElement('div');

            // Config data
            let cost = 0;

            // Find card config
            const cardConfig = Object.values(CONFIG.CARDS).find(c => c.id === card.id);
            if (cardConfig) {
                // Determine type
                const isUnit = cardConfig.type === 'unit';

                // Get Cost
                if (isUnit) {
                    cost = CONFIG.UNITS[cardConfig.unitId].cost;
                } else {
                    cost = cardConfig.cost;
                }

                // Type Visuals
                const typeClass = isUnit ? 'unit' : 'spell';
                const mark = isUnit ? '○' : '◆';

                el.className = `card ${typeClass} ${index === selectedIndex ? 'selected' : ''}`;

                // Cooldown Visuals
                let cooldownHtml = '';
                if (card.cooldown && card.cooldown > 0) {
                    el.classList.add('cooldown');
                    cooldownHtml = `<div class="card-cooldown">${Math.ceil(card.cooldown)}</div>`;
                    el.style.opacity = '0.6';
                    el.style.pointerEvents = 'none'; // CSS handles this but safe to add
                }

                el.innerHTML = `
                    <div class="card-mark">${mark}</div>
                    <div class="card-cost">${cost}</div>
                    <div class="card-image-box">
                        ${cardConfig.image ? `<img src="${cardConfig.image}" class="card-image" alt="">` : ''}
                    </div>
                    <div class="card-name">${cardConfig.name}</div>
                    <div class="card-type">${isUnit ? '顯現' : '調律'}</div>
                    <div class="card-desc">${cardConfig.desc || ''}</div>
                    ${cooldownHtml}
                 `;

                el.onclick = () => {
                    if (this.callbacks.onCardSelect) {
                        this.callbacks.onCardSelect(index);
                    }
                };
            }
            container.appendChild(el);
        });
    },

    showGameOver(victory, rank) {
        this.elements.modal.classList.remove('hidden');
        if (victory) {
            this.elements.modalTitle.innerText = "MISSION CLEAR";
            this.elements.modalTitle.style.color = "#50E3C2";
            this.elements.modalDesc.innerText = "Signal Stabilized.";
            this.elements.modalRank.classList.remove('hidden');
            this.elements.modalRank.innerText = `RANK: ${rank}`;
        } else {
            this.elements.modalTitle.innerText = "SIGNAL LOST";
            this.elements.modalTitle.style.color = "#E02020";
            this.elements.modalDesc.innerText = "Base destruction imminent.";
            this.elements.modalRank.classList.add('hidden');
        }
    }
};
