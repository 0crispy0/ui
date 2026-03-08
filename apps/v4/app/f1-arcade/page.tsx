"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import type { Metadata } from "next"

// --- Constants ---
const CANVAS_WIDTH = 480
const CANVAS_HEIGHT = 720
const CAR_WIDTH = 40
const CAR_HEIGHT = 72
const ROAD_LINE_WIDTH = 4
const ROAD_LINE_HEIGHT = 40
const ROAD_LINE_GAP = 30
const LANE_COUNT = 4
const ROAD_LEFT = 60
const ROAD_RIGHT = CANVAS_WIDTH - 60
const ROAD_WIDTH = ROAD_RIGHT - ROAD_LEFT
const LANE_WIDTH = ROAD_WIDTH / LANE_COUNT
const EXPLOSION_DURATION = 40
const INVINCIBLE_DURATION = 90

// Colors
const PAPAYA_ORANGE = "#FF8000"
const MCLAREN_BLUE = "#0090FF"
const MERCEDES_TEAL = "#27F4D2"
const MERCEDES_BLACK = "#111111"
const ASTON_GREEN = "#229971"
const ASTON_YELLOW = "#CEDC00"
const ROAD_GRAY = "#1a1a1a"
const GRASS_GREEN = "#1b5e20"
const GRASS_LIGHT = "#2e7d32"
const CURB_RED = "#d32f2f"
const CURB_WHITE = "#ffffff"
const LINE_WHITE = "#ffffff"

type GameState = "menu" | "playing" | "gameover"

interface Opponent {
  x: number
  y: number
  lane: number
  speed: number
  driver: "russell" | "stroll"
  wobble: number
  wobbleDir: number
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  color: string
  size: number
}

interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  life: number
}

function getLaneX(lane: number): number {
  return ROAD_LEFT + lane * LANE_WIDTH + LANE_WIDTH / 2
}

function drawCar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  primaryColor: string,
  secondaryColor: string,
  driverName: string,
  number: string,
  isPlayer: boolean,
  flash: boolean
) {
  if (flash && Math.floor(Date.now() / 80) % 2 === 0) return

  ctx.save()
  ctx.translate(x, y)

  // Shadow
  ctx.fillStyle = "rgba(0,0,0,0.3)"
  ctx.beginPath()
  ctx.ellipse(0, 8, CAR_WIDTH / 2 + 2, CAR_HEIGHT / 2 - 6, 0, 0, Math.PI * 2)
  ctx.fill()

  // Main body
  ctx.fillStyle = primaryColor
  ctx.beginPath()
  ctx.moveTo(-CAR_WIDTH / 2 + 4, CAR_HEIGHT / 2)
  ctx.lineTo(-CAR_WIDTH / 2, CAR_HEIGHT / 2 - 12)
  ctx.lineTo(-CAR_WIDTH / 2 + 2, -CAR_HEIGHT / 2 + 16)
  ctx.lineTo(-CAR_WIDTH / 2 + 8, -CAR_HEIGHT / 2 + 4)
  ctx.lineTo(-4, -CAR_HEIGHT / 2)
  ctx.lineTo(4, -CAR_HEIGHT / 2)
  ctx.lineTo(CAR_WIDTH / 2 - 8, -CAR_HEIGHT / 2 + 4)
  ctx.lineTo(CAR_WIDTH / 2 - 2, -CAR_HEIGHT / 2 + 16)
  ctx.lineTo(CAR_WIDTH / 2, CAR_HEIGHT / 2 - 12)
  ctx.lineTo(CAR_WIDTH / 2 - 4, CAR_HEIGHT / 2)
  ctx.closePath()
  ctx.fill()

  // Front wing
  ctx.fillStyle = secondaryColor
  ctx.fillRect(-CAR_WIDTH / 2 - 4, -CAR_HEIGHT / 2 - 2, CAR_WIDTH + 8, 8)

  // Rear wing
  ctx.fillStyle = secondaryColor
  ctx.fillRect(-CAR_WIDTH / 2 - 2, CAR_HEIGHT / 2 - 6, CAR_WIDTH + 4, 8)

  // Cockpit
  ctx.fillStyle = "#111"
  ctx.beginPath()
  ctx.ellipse(0, -4, 8, 14, 0, 0, Math.PI * 2)
  ctx.fill()

  // Helmet
  ctx.fillStyle = secondaryColor
  ctx.beginPath()
  ctx.arc(0, -10, 5, 0, Math.PI * 2)
  ctx.fill()

  // Side pods
  ctx.fillStyle = secondaryColor
  ctx.fillRect(-CAR_WIDTH / 2 + 1, -8, 6, 20)
  ctx.fillRect(CAR_WIDTH / 2 - 7, -8, 6, 20)

  // Tires
  ctx.fillStyle = "#222"
  ctx.fillRect(-CAR_WIDTH / 2 - 5, -CAR_HEIGHT / 2 + 8, 7, 16)
  ctx.fillRect(CAR_WIDTH / 2 - 2, -CAR_HEIGHT / 2 + 8, 7, 16)
  ctx.fillRect(-CAR_WIDTH / 2 - 5, CAR_HEIGHT / 2 - 20, 7, 16)
  ctx.fillRect(CAR_WIDTH / 2 - 2, CAR_HEIGHT / 2 - 20, 7, 16)

  // Number
  ctx.fillStyle = "#fff"
  ctx.font = "bold 11px monospace"
  ctx.textAlign = "center"
  ctx.fillText(number, 0, 18)

  ctx.restore()
}

function drawExplosion(
  ctx: CanvasRenderingContext2D,
  particles: Particle[]
) {
  for (const p of particles) {
    const alpha = p.life / p.maxLife
    ctx.globalAlpha = alpha
    ctx.fillStyle = p.color
    ctx.beginPath()
    ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

export default function F1ArcadePage() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [gameState, setGameState] = useState<GameState>("menu")
  const [score, setScore] = useState(0)
  const [highScore, setHighScore] = useState(0)
  const gameRef = useRef<{
    playerLane: number
    playerX: number
    playerTargetX: number
    opponents: Opponent[]
    roadOffset: number
    speed: number
    score: number
    frameCount: number
    spawnTimer: number
    particles: Particle[]
    sparks: Spark[]
    explosionTimer: number
    invincibleTimer: number
    shakeX: number
    shakeY: number
    level: number
    dodged: number
    keysDown: Set<string>
    touchStartX: number | null
    gameState: GameState
  }>({
    playerLane: 1,
    playerX: getLaneX(1),
    playerTargetX: getLaneX(1),
    opponents: [],
    roadOffset: 0,
    speed: 3,
    score: 0,
    frameCount: 0,
    spawnTimer: 0,
    particles: [],
    sparks: [],
    explosionTimer: 0,
    invincibleTimer: 0,
    shakeX: 0,
    shakeY: 0,
    level: 1,
    dodged: 0,
    keysDown: new Set(),
    touchStartX: null,
    gameState: "menu",
  })

  const startGame = useCallback(() => {
    const g = gameRef.current
    g.playerLane = 1
    g.playerX = getLaneX(1)
    g.playerTargetX = getLaneX(1)
    g.opponents = []
    g.roadOffset = 0
    g.speed = 3
    g.score = 0
    g.frameCount = 0
    g.spawnTimer = 0
    g.particles = []
    g.sparks = []
    g.explosionTimer = 0
    g.invincibleTimer = 0
    g.shakeX = 0
    g.shakeY = 0
    g.level = 1
    g.dodged = 0
    g.gameState = "playing"
    setGameState("playing")
    setScore(0)
  }, [])

  useEffect(() => {
    const stored = localStorage.getItem("f1-arcade-highscore")
    if (stored) setHighScore(parseInt(stored))
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext("2d")!
    let animFrame: number

    const handleKeyDown = (e: KeyboardEvent) => {
      gameRef.current.keysDown.add(e.key)

      if (gameRef.current.gameState === "menu" && (e.key === " " || e.key === "Enter")) {
        startGame()
        return
      }

      if (gameRef.current.gameState === "gameover" && (e.key === " " || e.key === "Enter")) {
        startGame()
        return
      }

      if (gameRef.current.gameState === "playing") {
        const g = gameRef.current
        if ((e.key === "ArrowLeft" || e.key === "a") && g.playerLane > 0) {
          g.playerLane--
          g.playerTargetX = getLaneX(g.playerLane)
        }
        if ((e.key === "ArrowRight" || e.key === "d") && g.playerLane < LANE_COUNT - 1) {
          g.playerLane++
          g.playerTargetX = getLaneX(g.playerLane)
        }
      }
    }

    const handleKeyUp = (e: KeyboardEvent) => {
      gameRef.current.keysDown.delete(e.key)
    }

    const handleTouchStart = (e: TouchEvent) => {
      if (gameRef.current.gameState === "menu" || gameRef.current.gameState === "gameover") {
        startGame()
        return
      }
      gameRef.current.touchStartX = e.touches[0].clientX
    }

    const handleTouchEnd = (e: TouchEvent) => {
      const g = gameRef.current
      if (g.touchStartX === null || g.gameState !== "playing") return

      const diff = e.changedTouches[0].clientX - g.touchStartX
      if (Math.abs(diff) > 30) {
        if (diff < 0 && g.playerLane > 0) {
          g.playerLane--
          g.playerTargetX = getLaneX(g.playerLane)
        } else if (diff > 0 && g.playerLane < LANE_COUNT - 1) {
          g.playerLane++
          g.playerTargetX = getLaneX(g.playerLane)
        }
      }
      g.touchStartX = null
    }

    window.addEventListener("keydown", handleKeyDown)
    window.addEventListener("keyup", handleKeyUp)
    canvas.addEventListener("touchstart", handleTouchStart)
    canvas.addEventListener("touchend", handleTouchEnd)

    function spawnOpponent() {
      const g = gameRef.current
      const lane = Math.floor(Math.random() * LANE_COUNT)

      // Avoid spawning on top of another opponent in same lane
      const tooClose = g.opponents.some(
        (o) => o.lane === lane && o.y < 100
      )
      if (tooClose) return

      const driver = Math.random() > 0.5 ? "russell" : "stroll"
      g.opponents.push({
        x: getLaneX(lane),
        y: -CAR_HEIGHT,
        lane,
        speed: 1 + Math.random() * 1.5 + g.level * 0.3,
        driver,
        wobble: 0,
        wobbleDir: Math.random() > 0.5 ? 1 : -1,
      })
    }

    function createExplosion(x: number, y: number) {
      const g = gameRef.current
      const colors = [PAPAYA_ORANGE, MCLAREN_BLUE, "#ff4444", "#ffaa00", "#ffffff", "#ff6600"]
      for (let i = 0; i < 35; i++) {
        const angle = Math.random() * Math.PI * 2
        const spd = 1 + Math.random() * 5
        g.particles.push({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd - 2,
          life: 30 + Math.random() * 30,
          maxLife: 60,
          color: colors[Math.floor(Math.random() * colors.length)],
          size: 2 + Math.random() * 6,
        })
      }
    }

    function checkCollision(g: typeof gameRef.current): boolean {
      const playerY = CANVAS_HEIGHT - 120
      const px = g.playerX
      for (const opp of g.opponents) {
        const dx = Math.abs(px - opp.x)
        const dy = Math.abs(playerY - opp.y)
        if (dx < CAR_WIDTH - 4 && dy < CAR_HEIGHT - 8) {
          return true
        }
      }
      return false
    }

    function drawRoad(ctx: CanvasRenderingContext2D, g: typeof gameRef.current) {
      // Grass
      ctx.fillStyle = GRASS_GREEN
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)

      // Grass stripes
      ctx.fillStyle = GRASS_LIGHT
      for (let y = -40 + (g.roadOffset % 80); y < CANVAS_HEIGHT + 40; y += 80) {
        ctx.fillRect(0, y, ROAD_LEFT - 16, 40)
        ctx.fillRect(ROAD_RIGHT + 16, y, CANVAS_WIDTH - ROAD_RIGHT - 16, 40)
      }

      // Curbs (left)
      for (let y = -20 + (g.roadOffset % 40); y < CANVAS_HEIGHT + 20; y += 40) {
        ctx.fillStyle = CURB_RED
        ctx.fillRect(ROAD_LEFT - 14, y, 14, 20)
        ctx.fillStyle = CURB_WHITE
        ctx.fillRect(ROAD_LEFT - 14, y + 20, 14, 20)
      }

      // Curbs (right)
      for (let y = -20 + (g.roadOffset % 40); y < CANVAS_HEIGHT + 20; y += 40) {
        ctx.fillStyle = CURB_RED
        ctx.fillRect(ROAD_RIGHT, y, 14, 20)
        ctx.fillStyle = CURB_WHITE
        ctx.fillRect(ROAD_RIGHT, y + 20, 14, 20)
      }

      // Road surface
      ctx.fillStyle = ROAD_GRAY
      ctx.fillRect(ROAD_LEFT, 0, ROAD_WIDTH, CANVAS_HEIGHT)

      // Road texture (subtle grain)
      ctx.fillStyle = "rgba(255,255,255,0.015)"
      for (let y = 0; y < CANVAS_HEIGHT; y += 3) {
        ctx.fillRect(ROAD_LEFT, y, ROAD_WIDTH, 1)
      }

      // Lane markings
      for (let lane = 1; lane < LANE_COUNT; lane++) {
        const lx = ROAD_LEFT + lane * LANE_WIDTH
        for (
          let y = -ROAD_LINE_HEIGHT + (g.roadOffset % (ROAD_LINE_HEIGHT + ROAD_LINE_GAP));
          y < CANVAS_HEIGHT;
          y += ROAD_LINE_HEIGHT + ROAD_LINE_GAP
        ) {
          ctx.fillStyle = "rgba(255,255,255,0.4)"
          ctx.fillRect(lx - ROAD_LINE_WIDTH / 2, y, ROAD_LINE_WIDTH, ROAD_LINE_HEIGHT)
        }
      }
    }

    function drawHUD(ctx: CanvasRenderingContext2D, g: typeof gameRef.current) {
      // Score panel
      ctx.fillStyle = "rgba(0,0,0,0.7)"
      ctx.beginPath()
      ctx.roundRect(CANVAS_WIDTH / 2 - 80, 8, 160, 36, 8)
      ctx.fill()

      ctx.fillStyle = "#fff"
      ctx.font = "bold 14px monospace"
      ctx.textAlign = "center"
      ctx.fillText(`SCORE: ${g.score}`, CANVAS_WIDTH / 2, 32)

      // Speed indicator
      ctx.fillStyle = "rgba(0,0,0,0.7)"
      ctx.beginPath()
      ctx.roundRect(CANVAS_WIDTH - 90, 8, 82, 36, 8)
      ctx.fill()

      const speedKmh = Math.floor(150 + g.speed * 30)
      ctx.fillStyle = speedKmh > 280 ? "#ff4444" : "#00ff88"
      ctx.font = "bold 12px monospace"
      ctx.textAlign = "center"
      ctx.fillText(`${speedKmh} km/h`, CANVAS_WIDTH - 49, 30)

      // Level
      ctx.fillStyle = "rgba(0,0,0,0.7)"
      ctx.beginPath()
      ctx.roundRect(8, 8, 75, 36, 8)
      ctx.fill()

      ctx.fillStyle = PAPAYA_ORANGE
      ctx.font = "bold 12px monospace"
      ctx.textAlign = "center"
      ctx.fillText(`LAP ${g.level}`, 45, 30)

      // Dodged counter
      ctx.fillStyle = "rgba(0,0,0,0.5)"
      ctx.beginPath()
      ctx.roundRect(8, 50, 75, 28, 6)
      ctx.fill()

      ctx.fillStyle = "#aaa"
      ctx.font = "10px monospace"
      ctx.fillText(`DODGED: ${g.dodged}`, 45, 68)
    }

    function drawMenu(ctx: CanvasRenderingContext2D) {
      // Background
      ctx.fillStyle = "#0a0a0a"
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)

      // Racing stripes
      ctx.fillStyle = PAPAYA_ORANGE
      ctx.fillRect(0, 0, 8, CANVAS_HEIGHT)
      ctx.fillRect(CANVAS_WIDTH - 8, 0, 8, CANVAS_HEIGHT)

      ctx.fillStyle = MCLAREN_BLUE
      ctx.fillRect(12, 0, 4, CANVAS_HEIGHT)
      ctx.fillRect(CANVAS_WIDTH - 16, 0, 4, CANVAS_HEIGHT)

      // Title
      ctx.fillStyle = PAPAYA_ORANGE
      ctx.font = "bold 42px monospace"
      ctx.textAlign = "center"
      ctx.fillText("F1 ARCADE", CANVAS_WIDTH / 2, 140)

      ctx.fillStyle = MCLAREN_BLUE
      ctx.font = "bold 18px monospace"
      ctx.fillText("PIASTRI'S SURVIVAL", CANVAS_WIDTH / 2, 175)

      // Draw player car preview
      drawCar(ctx, CANVAS_WIDTH / 2, 270, PAPAYA_ORANGE, MCLAREN_BLUE, "Piastri", "81", true, false)

      // Instructions
      ctx.fillStyle = "#888"
      ctx.font = "14px monospace"
      ctx.fillText("Dodge the reckless drivers!", CANVAS_WIDTH / 2, 350)

      // Opponent preview
      ctx.font = "12px monospace"
      ctx.fillStyle = MERCEDES_TEAL
      ctx.fillText("George Russell #63", CANVAS_WIDTH / 2 - 80, 410)
      drawCar(ctx, CANVAS_WIDTH / 2 - 80, 455, MERCEDES_TEAL, MERCEDES_BLACK, "Russell", "63", false, false)

      ctx.fillStyle = ASTON_GREEN
      ctx.fillText("Lance Stroll #18", CANVAS_WIDTH / 2 + 80, 410)
      drawCar(ctx, CANVAS_WIDTH / 2 + 80, 455, ASTON_GREEN, ASTON_YELLOW, "Stroll", "18", false, false)

      // Controls
      ctx.fillStyle = "#666"
      ctx.font = "11px monospace"
      ctx.fillText("ARROW KEYS / A,D / SWIPE", CANVAS_WIDTH / 2, 540)

      // Start prompt
      const pulse = 0.5 + 0.5 * Math.sin(Date.now() / 300)
      ctx.globalAlpha = pulse
      ctx.fillStyle = "#fff"
      ctx.font = "bold 20px monospace"
      ctx.fillText("PRESS SPACE TO START", CANVAS_WIDTH / 2, 620)
      ctx.globalAlpha = 1

      // High score
      const hs = parseInt(localStorage.getItem("f1-arcade-highscore") || "0")
      if (hs > 0) {
        ctx.fillStyle = "#555"
        ctx.font = "12px monospace"
        ctx.fillText(`HIGH SCORE: ${hs}`, CANVAS_WIDTH / 2, 660)
      }
    }

    function drawGameOver(ctx: CanvasRenderingContext2D, g: typeof gameRef.current) {
      // Dim overlay
      ctx.fillStyle = "rgba(0,0,0,0.75)"
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)

      // Panel
      ctx.fillStyle = "rgba(20,20,20,0.95)"
      ctx.beginPath()
      ctx.roundRect(CANVAS_WIDTH / 2 - 150, 180, 300, 360, 16)
      ctx.fill()
      ctx.strokeStyle = PAPAYA_ORANGE
      ctx.lineWidth = 2
      ctx.stroke()

      ctx.fillStyle = "#ff4444"
      ctx.font = "bold 32px monospace"
      ctx.textAlign = "center"
      ctx.fillText("RETIRED", CANVAS_WIDTH / 2, 240)

      ctx.fillStyle = "#888"
      ctx.font = "14px monospace"
      ctx.fillText("DNF - Contact", CANVAS_WIDTH / 2, 270)

      ctx.fillStyle = "#fff"
      ctx.font = "bold 18px monospace"
      ctx.fillText(`SCORE: ${g.score}`, CANVAS_WIDTH / 2, 320)

      const hs = parseInt(localStorage.getItem("f1-arcade-highscore") || "0")
      ctx.fillStyle = g.score >= hs && g.score > 0 ? "#ffaa00" : "#888"
      ctx.font = "14px monospace"
      ctx.fillText(
        g.score >= hs && g.score > 0
          ? `NEW HIGH SCORE!`
          : `HIGH SCORE: ${hs}`,
        CANVAS_WIDTH / 2,
        350
      )

      ctx.fillStyle = "#aaa"
      ctx.font = "12px monospace"
      ctx.fillText(`Lap: ${g.level}`, CANVAS_WIDTH / 2, 390)
      ctx.fillText(`Cars Dodged: ${g.dodged}`, CANVAS_WIDTH / 2, 415)
      ctx.fillText(`Top Speed: ${Math.floor(150 + g.speed * 30)} km/h`, CANVAS_WIDTH / 2, 440)

      const pulse = 0.5 + 0.5 * Math.sin(Date.now() / 300)
      ctx.globalAlpha = pulse
      ctx.fillStyle = PAPAYA_ORANGE
      ctx.font = "bold 16px monospace"
      ctx.fillText("PRESS SPACE TO RETRY", CANVAS_WIDTH / 2, 500)
      ctx.globalAlpha = 1
    }

    function gameLoop() {
      const g = gameRef.current

      if (g.gameState === "menu") {
        drawMenu(ctx)
        animFrame = requestAnimationFrame(gameLoop)
        return
      }

      if (g.gameState === "playing") {
        g.frameCount++

        // Increase speed over time
        g.speed = 3 + g.frameCount * 0.002
        const newLevel = Math.floor(g.frameCount / 600) + 1
        if (newLevel > g.level) {
          g.level = newLevel
        }

        // Score
        g.score = Math.floor(g.frameCount / 3)

        // Spawn opponents
        g.spawnTimer--
        if (g.spawnTimer <= 0) {
          spawnOpponent()
          const baseInterval = Math.max(30, 80 - g.level * 5)
          g.spawnTimer = baseInterval + Math.floor(Math.random() * 40)
        }

        // Move player smoothly
        const lerpSpeed = 0.2
        g.playerX += (g.playerTargetX - g.playerX) * lerpSpeed

        // Move opponents
        for (const opp of g.opponents) {
          opp.y += g.speed + opp.speed

          // Russell swerves aggressively
          if (opp.driver === "russell") {
            opp.wobble += 0.08 * opp.wobbleDir
            if (Math.abs(opp.wobble) > 1) opp.wobbleDir *= -1
            opp.x = getLaneX(opp.lane) + opp.wobble * 15
          }

          // Stroll drifts slowly toward player
          if (opp.driver === "stroll") {
            const diff = g.playerX - opp.x
            opp.x += Math.sign(diff) * 0.3
          }
        }

        // Remove off-screen opponents and count dodged
        const beforeLen = g.opponents.length
        g.opponents = g.opponents.filter((o) => {
          if (o.y > CANVAS_HEIGHT + CAR_HEIGHT) {
            g.dodged++
            return false
          }
          return true
        })

        // Road scroll
        g.roadOffset += g.speed

        // Invincibility countdown
        if (g.invincibleTimer > 0) g.invincibleTimer--

        // Collision
        if (g.invincibleTimer <= 0 && checkCollision(g)) {
          createExplosion(g.playerX, CANVAS_HEIGHT - 120)
          g.explosionTimer = EXPLOSION_DURATION
          g.gameState = "gameover"
          setGameState("gameover")
          setScore(g.score)

          const hs = parseInt(localStorage.getItem("f1-arcade-highscore") || "0")
          if (g.score > hs) {
            localStorage.setItem("f1-arcade-highscore", g.score.toString())
            setHighScore(g.score)
          }
        }

        // Screen shake
        if (g.explosionTimer > 0) {
          g.shakeX = (Math.random() - 0.5) * 8
          g.shakeY = (Math.random() - 0.5) * 8
          g.explosionTimer--
        } else {
          g.shakeX = 0
          g.shakeY = 0
        }

        // Update particles
        g.particles = g.particles.filter((p) => {
          p.x += p.vx
          p.y += p.vy
          p.vy += 0.1
          p.life--
          return p.life > 0
        })
      }

      // -- RENDER --
      ctx.save()
      ctx.translate(gameRef.current.shakeX, gameRef.current.shakeY)

      drawRoad(ctx, g)

      // Draw opponents
      for (const opp of g.opponents) {
        if (opp.driver === "russell") {
          drawCar(ctx, opp.x, opp.y, MERCEDES_TEAL, MERCEDES_BLACK, "Russell", "63", false, false)
        } else {
          drawCar(ctx, opp.x, opp.y, ASTON_GREEN, ASTON_YELLOW, "Stroll", "18", false, false)
        }
      }

      // Draw player
      const playerY = CANVAS_HEIGHT - 120
      drawCar(
        ctx,
        g.playerX,
        playerY,
        PAPAYA_ORANGE,
        MCLAREN_BLUE,
        "Piastri",
        "81",
        true,
        g.invincibleTimer > 0
      )

      // Exhaust particles when playing
      if (g.gameState === "playing" && g.frameCount % 2 === 0) {
        g.sparks = g.sparks || []
        g.sparks.push({
          x: g.playerX + (Math.random() - 0.5) * 6,
          y: playerY + CAR_HEIGHT / 2 + 4,
          vx: (Math.random() - 0.5) * 0.5,
          vy: 1 + Math.random() * 2,
          life: 10 + Math.random() * 10,
        })
      }

      // Draw sparks
      if (g.sparks) {
        g.sparks = g.sparks.filter((s) => {
          s.x += s.vx
          s.y += s.vy
          s.life--
          const alpha = s.life / 20
          ctx.globalAlpha = alpha
          ctx.fillStyle = `hsl(${20 + Math.random() * 20}, 100%, ${50 + Math.random() * 30}%)`
          ctx.beginPath()
          ctx.arc(s.x, s.y, 1.5, 0, Math.PI * 2)
          ctx.fill()
          ctx.globalAlpha = 1
          return s.life > 0
        })
      }

      // Draw explosion particles
      drawExplosion(ctx, g.particles)

      // HUD
      if (g.gameState === "playing") {
        drawHUD(ctx, g)
      }

      ctx.restore()

      // Game over overlay
      if (g.gameState === "gameover") {
        drawGameOver(ctx, g)
      }

      animFrame = requestAnimationFrame(gameLoop)
    }

    animFrame = requestAnimationFrame(gameLoop)

    return () => {
      cancelAnimationFrame(animFrame)
      window.removeEventListener("keydown", handleKeyDown)
      window.removeEventListener("keyup", handleKeyUp)
      canvas.removeEventListener("touchstart", handleTouchStart)
      canvas.removeEventListener("touchend", handleTouchEnd)
    }
  }, [startGame])

  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center bg-black"
      style={{ touchAction: "none" }}
    >
      <canvas
        ref={canvasRef}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        className="rounded-lg shadow-2xl"
        style={{
          maxWidth: "100vw",
          maxHeight: "100vh",
          imageRendering: "pixelated",
        }}
      />
      <p className="mt-4 text-xs text-zinc-600">
        Oscar Piastri&apos;s F1 Survival - Dodge Russell &amp; Stroll!
      </p>
    </div>
  )
}
