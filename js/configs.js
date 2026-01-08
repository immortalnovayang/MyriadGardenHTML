export const CONFIG = {
    FPS: 60,
    GRID: {
        ROWS: 3,
        COLS: 12,
        CELL_WIDTH: 80,
        CELL_HEIGHT: 80,
        START_X: 50,
        START_Y: 150
    },
    PLAYER: {
        MAX_HP: 5,
        INITIAL_MP: 10,
        MAX_MP: 20,
        MP_REGEN: 1, // per second
        DRAW_INTERVAL: 3, // seconds
        MAX_HAND_SIZE: 5,
        INITIAL_HAND_SIZE: 10 // Start with full deck for demo or specific logic
    },
    LEVEL: {
        TOTAL_TIME: 120, // seconds
        STAGES: [
            { start: 0, end: 30, name: "覺醒 (Awakening)", spawnInterval: 8, enemies: ["shadow_glitch"], concurrentLanes: 1 },
            { start: 30, end: 60, name: "侵蝕 (Invasion)", spawnInterval: 5, enemies: ["shadow_glitch", "data_junk"], concurrentLanes: 1 },
            { start: 60, end: 100, name: "雜訊高峰 (Glitch Peak)", spawnInterval: 3, enemies: ["shadow_glitch", "data_junk"], concurrentLanes: 2 },
            { start: 100, end: 120, name: "最後校準 (Final Calibration)", spawnInterval: 3, enemies: ["shadow_glitch", "data_junk", "signal_banshee"], concurrentLanes: 3, special: "rush" }
        ]
    },
    UNITS: {
        zashiki: {
            name: "座敷童子",
            abbr: "座",
            type: "support",
            cost: 6,
            hp: 25,
            atk: 0,
            range: 0,
            color: "#F5A623",
            effect: "mp_regen_boost",
            image: "img/unit/zashiki.png"
        },
        ashigaru: {
            name: "機關足輕",
            abbr: "輕",
            type: "tank",
            cost: 3,
            hp: 100,
            atk: 5,
            range: 1,
            color: "#4A90E2",
            effect: "shield_block",
            image: "img/unit/ashigaru.png"
        },
        kappa: {
            name: "河童快遞",
            abbr: "河",
            type: "dps",
            cost: 4,
            hp: 40,
            atk: 12,
            range: 6,
            color: "#50E3C2",
            image: "img/unit/kappa.png"
        },
        paper_doll: {
            name: "紙人·偽裝",
            abbr: "紙",
            type: "fodder",
            cost: 1,
            hp: 1,
            atk: 1,
            range: 1,
            color: "#F8F8F8",
            effect: "death_explosion",
            image: "img/unit/paper_doll.png"
        }
    },
    CARDS: {
        // Starters (10 cards total)
        zashiki: {
            id: "c_zashiki",
            name: "座敷童子",
            type: "unit",
            unitId: "zashiki",
            count: 1,
            desc: "【英雄】\n存活時加速資源獲取。",
            image: "img/unit/zashiki.png"
        },
        ashigaru: {
            id: "c_ashigaru",
            name: "機關足輕",
            type: "unit",
            unitId: "ashigaru",
            count: 3,
            desc: "坦克單位。\n20%機率格擋免傷。",
            image: "img/unit/ashigaru.png"
        },
        kappa: {
            id: "c_kappa",
            name: "河童快遞",
            type: "unit",
            unitId: "kappa",
            count: 3,
            desc: "遠程輸出。\n平衡型機動射手。",
            image: "img/unit/kappa.png"
        },
        paper_doll: {
            id: "c_paper_doll",
            name: "紙人·偽裝",
            type: "unit",
            unitId: "paper_doll",
            count: 1,
            desc: "低耗砲灰。\n僅有1HP的一擊盾。\n會爆炸",
            image: "img/unit/paper_doll.png"
        },
        // Attunement Cards
        awakening: {
            id: "c_awakening",
            name: "神格覺醒",
            type: "spell",
            effect: "buff_awakening",
            cost: 2,
            count: 1,
            duration: 4,
            desc: "攻速翻倍。\n英雄目標持續8秒。",
            image: "img/spell/awakening.png"
        },
        eclipse: {
            id: "c_eclipse",
            name: "月食",
            type: "spell",
            effect: "damage_eclipse",
            amount: 50,
            cost: 5,
            count: 1,
            desc: "範圍50傷害。\n區域內召喚MP-1。",
            image: "img/spell/eclipse.png"
        },
        data_sync: {
            id: "c_data_sync",
            name: "數據同步",
            type: "spell",
            effect: "draw_cards",
            amount: 2,
            cost: 8,
            count: 1,
            desc: "立即抽取2張卡片。\n消耗過剩資源同步數據。",
            image: "img/spell/data_sync.png"
        }
    },
    ENEMIES: {
        shadow_glitch: { name: "【浮塵·影偽】", abbr: "影", hp: 40, atk: 8, speed: 1.0, color: "#9013FE", rewardMP: 0, image: "img/unit/shadow_glitch.png" },
        data_junk: { name: "【廢料·機關骸】", abbr: "骸", hp: 180, atk: 5, speed: 0.3, color: "#4A4A4A", rewardMP: 0, image: "img/unit/data_junk.png" },
        signal_banshee: { name: "【干擾·電磁靈】", abbr: "靈", hp: 30, atk: 3, speed: 0.6, range: 3, color: "#D0021B", rewardMP: 0, image: "img/unit/signal_banshee.png" }
    }
};
