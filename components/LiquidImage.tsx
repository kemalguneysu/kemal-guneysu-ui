'use client'

import React, { useEffect, useRef, useState } from 'react'

const LERP_FACTOR = 0.05
const MAX_TRAIL = 15

interface Point {
    x: number
    y: number
}

export interface TextSegment {
    text: string
    defaultColor: string // CSS color for the cover (canvas)
    revealColor: string  // CSS color or "gradient" for the reveal (JSX)
    isGradient?: boolean
}

interface HeroV2Props {
    coverImage: string
    revealImage: string
    segments: TextSegment[]
}

export function HeroV2({ coverImage, revealImage, segments }: HeroV2Props) {
    const containerRef = useRef<HTMLDivElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const maskCanvasRef = useRef<HTMLCanvasElement | null>(null)
    const [imagesLoaded, setImagesLoaded] = useState(false)

    const mousePos = useRef<Point>({ x: 0, y: 0 })
    const trail = useRef<Point[]>([])
    const modernImgRef = useRef<HTMLImageElement | null>(null)
    const wildImgRef = useRef<HTMLImageElement | null>(null)

    useEffect(() => {
        const modernImg = new Image()
        const wildImg = new Image()

        let loadedCount = 0
        const onImageLoad = () => {
            loadedCount++
            if (loadedCount === 2) {
                modernImgRef.current = modernImg
                wildImgRef.current = wildImg
                setImagesLoaded(true)
            }
        }

        modernImg.onload = onImageLoad
        wildImg.onload = onImageLoad
        modernImg.src = coverImage
        wildImg.src = revealImage

        maskCanvasRef.current = document.createElement('canvas')
    }, [coverImage, revealImage])

    useEffect(() => {
        if (!imagesLoaded || !canvasRef.current || !containerRef.current || !maskCanvasRef.current) return

        const canvas = canvasRef.current
        const maskCanvas = maskCanvasRef.current
        const ctx = canvas.getContext('2d', { alpha: true })
        const maskCtx = maskCanvas.getContext('2d')

        if (!ctx || !maskCtx) return

        const resizeCanvas = () => {
            const { width, height } = containerRef.current!.getBoundingClientRect()
            canvas.width = width
            canvas.height = height
            maskCanvas.width = width
            maskCanvas.height = height

            // Initial mouse pos
            mousePos.current = { x: width / 2, y: height / 2 }
            // Populate initial trail
            trail.current = Array(MAX_TRAIL).fill({ x: width / 2, y: height / 2 })
        }

        window.addEventListener('resize', resizeCanvas)
        resizeCanvas()

        let animationFrameId: number

        const render = () => {
            const { width, height } = canvas
            const isMobile = width < 768
            const currentCircleRadius = isMobile ? 80 : 150

            // 1. Update trail with smooth follow
            const newTrail = [...trail.current]
            newTrail[0] = {
                x: newTrail[0].x + (mousePos.current.x - newTrail[0].x) * LERP_FACTOR,
                y: newTrail[0].y + (mousePos.current.y - newTrail[0].y) * LERP_FACTOR
            }

            for (let i = 1; i < MAX_TRAIL; i++) {
                newTrail[i] = {
                    x: newTrail[i].x + (newTrail[i - 1].x - newTrail[i].x) * LERP_FACTOR * 2,
                    y: newTrail[i].y + (newTrail[i - 1].y - newTrail[i].y) * LERP_FACTOR * 2
                }
            }
            trail.current = newTrail

            // 2. DRAW MASK (The Liquid Shape)
            maskCtx.clearRect(0, 0, width, height)

            maskCtx.fillStyle = 'white'
            newTrail.forEach((p, i) => {
                const ratio = 1 - i / MAX_TRAIL
                const size = currentCircleRadius * Math.pow(ratio, 1.8)
                maskCtx.beginPath()
                maskCtx.arc(p.x, p.y, size, 0, Math.PI * 2)
                maskCtx.fill()
            })

            // 3. DRAW MAIN CANVAS
            ctx.clearRect(0, 0, width, height)

            // Cover Image - Draw with right alignment on mobile to focus on the garden content
            ctx.globalCompositeOperation = 'source-over'
            if (modernImgRef.current) {
                const img = modernImgRef.current
                const imgRatio = img.width / img.height
                const canvasRatio = width / height

                let drawW, drawH, drawX, drawY
                if (canvasRatio > imgRatio) {
                    drawW = width
                    drawH = width / imgRatio
                    drawX = 0
                    drawY = (height - drawH) / 2
                } else {
                    drawW = height * imgRatio
                    drawH = height
                    // Center alignment (removed mobile shift)
                    drawX = (width - drawW) / 2
                    drawY = 0
                }
                ctx.drawImage(img, drawX, drawY, drawW, drawH)
            }

            // TEXT RENDERING LOGIC
            const fontSizeString = isMobile ? 'clamp(40px, 12vw, 60px)' : 'clamp(60px, 10vw, 120px)'
            // Approximate pixel size from clamp for canvas rendering
            // On desktop 10vw is the main driver, on mobile it scales between 40px and 60px
            const viewportVal = width * (isMobile ? 0.12 : 0.10)
            const minSize = isMobile ? 40 : 60
            const maxSize = isMobile ? 60 : 120
            const fontSize = Math.max(minSize, Math.min(maxSize, viewportVal))

            ctx.font = `bold ${fontSize}px "Outfit", sans-serif`
            ctx.textAlign = 'left'
            ctx.textBaseline = 'middle'

            const totalTextWidth = segments.reduce((acc, seg) => acc + ctx.measureText(seg.text).width, 0)
            let startX = (width - totalTextWidth) / 2
            const centerY = height / 2

            // DRAW REACTIVE PORTIONS (BEFORE MASKING)
            let currentX = startX
            segments.forEach(seg => {
                const segWidth = ctx.measureText(seg.text).width
                if (seg.defaultColor !== seg.revealColor) {
                    ctx.fillStyle = seg.defaultColor
                    ctx.fillText(seg.text, currentX, centerY)
                }
                currentX += segWidth
            })

            // 4. Reveal Step
            ctx.globalCompositeOperation = 'destination-out'
            ctx.filter = 'url(#gooey-filter)'
            ctx.drawImage(maskCanvas, 0, 0)
            ctx.filter = 'none'

            // 5. Draw PERSISTENT segments (AFTER MASKING)
            ctx.globalCompositeOperation = 'source-over'
            currentX = startX
            segments.forEach(seg => {
                const segWidth = ctx.measureText(seg.text).width
                if (seg.defaultColor === seg.revealColor) {
                    ctx.fillStyle = seg.defaultColor
                    ctx.fillText(seg.text, currentX, centerY)
                }
                currentX += segWidth
            })

            // 6. Draw Tint Layer
            ctx.globalAlpha = 0.35
            ctx.filter = 'url(#gooey-filter)'
            ctx.fillStyle = '#f5f0f0'
            newTrail.forEach((p, i) => {
                const ratio = 1 - i / MAX_TRAIL
                const size = currentCircleRadius * Math.pow(ratio, 1.8)
                ctx.beginPath()
                ctx.arc(p.x, p.y, size, 0, Math.PI * 2)
                ctx.fill()
            })
            ctx.filter = 'none'
            ctx.globalAlpha = 1.0

            animationFrameId = requestAnimationFrame(render)
        }

        render()

        return () => {
            window.removeEventListener('resize', resizeCanvas)
            cancelAnimationFrame(animationFrameId)
        }
    }, [imagesLoaded, segments])

    const handleMouseMove = (e: React.MouseEvent) => {
        if (!containerRef.current) return
        const rect = containerRef.current.getBoundingClientRect()
        mousePos.current = {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top
        }
    }

    const handleTouchMove = (e: React.TouchEvent) => {
        if (!containerRef.current) return
        const rect = containerRef.current.getBoundingClientRect()
        const touch = e.touches[0]
        mousePos.current = {
            x: touch.clientX - rect.left,
            y: touch.clientY - rect.top
        }
    }

    return (
        <section
            ref={containerRef}
            className="relative w-full h-screen overflow-hidden bg-center bg-cover bg-no-repeat"
            style={{ backgroundImage: `url('${revealImage}')` }}
            onMouseMove={handleMouseMove}
            onTouchMove={handleTouchMove}
        >
            {/* Reveal Text Background Layer */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0 px-4">
                <h1 className="font-outfit font-bold select-none text-center flex flex-wrap justify-center leading-tight"
                    style={{ fontSize: 'clamp(40px, 12vw, 120px)' }}>
                    {segments.map((seg, i) => {
                        const style: React.CSSProperties = {}
                        if (seg.isGradient) {
                            style.backgroundImage = seg.revealColor
                            style.WebkitBackgroundClip = 'text'
                            style.WebkitTextFillColor = 'transparent'
                        } else {
                            style.color = seg.revealColor
                        }

                        const isStable = seg.defaultColor === seg.revealColor
                        if (isStable) {
                            style.color = 'transparent'
                            style.WebkitTextFillColor = 'transparent'
                        }

                        return (
                            <span key={i} style={style}>
                                {seg.text}
                            </span>
                        )
                    })}
                </h1>
            </div>

            <svg style={{ position: 'absolute', width: 0, height: 0 }}>
                <defs>
                    <filter id="gooey-filter">
                        <feGaussianBlur in="SourceGraphic" stdDeviation="10" result="blur" />
                        <feColorMatrix
                            in="blur"
                            mode="matrix"
                            values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 35 -15"
                            result="gooey"
                        />
                    </filter>
                </defs>
            </svg>

            <canvas
                ref={canvasRef}
                className="absolute inset-0 block w-full h-full pointer-events-none z-10"
            />

            {!imagesLoaded && (
                <div className="absolute inset-0 bg-cream flex items-center justify-center z-50">
                    <div className="w-12 h-12 border-4 border-forest border-t-transparent rounded-full animate-spin" />
                </div>
            )}
        </section>
    )
}
