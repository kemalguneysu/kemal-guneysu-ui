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
    defaultColor: string
    revealColor: string
    /** default (cover) text gradient */
    isDefaultGradient?: boolean
    /** reveal text gradient */
    isGradient?: boolean
}

interface LiquidImageProps {
    coverImage: string
    revealImage: string
    /** Optional 3rd image: shown through the text as a mask (image-fill text) */
    textImage?: string
    segments: TextSegment[]
}

export function LiquidImage({ coverImage, revealImage, textImage, segments }: LiquidImageProps) {
    const containerRef = useRef<HTMLDivElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const maskCanvasRef = useRef<HTMLCanvasElement | null>(null)
    const coverTextRef = useRef<HTMLDivElement>(null)
    const revealTextRef = useRef<HTMLDivElement>(null)
    const [imagesLoaded, setImagesLoaded] = useState(false)

    const mousePos = useRef<Point>({ x: 0, y: 0 })
    const trail = useRef<Point[]>([])
    const coverImgRef = useRef<HTMLImageElement | null>(null)

    useEffect(() => {
        const coverImg = new Image()
        const revealImg = new Image()

        let loadedCount = 0
        const total = 2
        const onLoad = () => {
            loadedCount++
            if (loadedCount === total) {
                coverImgRef.current = coverImg
                setImagesLoaded(true)
            }
        }

        coverImg.onload = onLoad
        revealImg.onload = onLoad
        coverImg.src = coverImage
        revealImg.src = revealImage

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
            mousePos.current = { x: width / 2, y: height / 2 }
            trail.current = Array(MAX_TRAIL).fill({ x: width / 2, y: height / 2 })
        }

        window.addEventListener('resize', resizeCanvas)
        resizeCanvas()

        let animationFrameId: number

        const render = () => {
            const { width, height } = canvas
            const isMobile = width < 768
            const radius = isMobile ? 80 : 150

            // 1. Smooth trail
            const newTrail = [...trail.current]
            newTrail[0] = {
                x: newTrail[0].x + (mousePos.current.x - newTrail[0].x) * LERP_FACTOR,
                y: newTrail[0].y + (mousePos.current.y - newTrail[0].y) * LERP_FACTOR,
            }
            for (let i = 1; i < MAX_TRAIL; i++) {
                newTrail[i] = {
                    x: newTrail[i].x + (newTrail[i - 1].x - newTrail[i].x) * LERP_FACTOR * 2,
                    y: newTrail[i].y + (newTrail[i - 1].y - newTrail[i].y) * LERP_FACTOR * 2,
                }
            }
            trail.current = newTrail

            // 2. Blob circles → mask canvas
            maskCtx.clearRect(0, 0, width, height)
            maskCtx.fillStyle = 'white'
            newTrail.forEach((p, i) => {
                const ratio = 1 - i / MAX_TRAIL
                const size = radius * Math.pow(ratio, 1.8)
                maskCtx.beginPath()
                maskCtx.arc(p.x, p.y, size, 0, Math.PI * 2)
                maskCtx.fill()
            })

            // 3. Draw cover image
            ctx.clearRect(0, 0, width, height)
            ctx.globalCompositeOperation = 'source-over'
            if (coverImgRef.current) {
                const img = coverImgRef.current
                const imgR = img.width / img.height
                const canR = width / height
                let dw, dh, dx, dy
                if (canR > imgR) {
                    dw = width; dh = width / imgR; dx = 0; dy = (height - dh) / 2
                } else {
                    dw = height * imgR; dh = height; dx = (width - dw) / 2; dy = 0
                }
                ctx.drawImage(img, dx, dy, dw, dh)
            }

            // 4. Punch blob hole in cover image
            ctx.globalCompositeOperation = 'destination-out'
            ctx.filter = 'url(#gooey-filter)'
            ctx.drawImage(maskCanvas, 0, 0)
            ctx.filter = 'none'
            ctx.globalCompositeOperation = 'source-over'

            // Text maskesi için daireler (keskin kenar, blur yok)
            const coverCircles = newTrail.map((p, i) => {
                const ratio = 1 - i / MAX_TRAIL
                const size = radius * Math.pow(ratio, 1.8)
                return `<circle cx="${p.x}" cy="${p.y}" r="${size}"/>`
            }).join('')

            // Reveal daireleri cover ile birebir aynı olmalı.
            // Fazla büyütme kenarda reveal halo/border etkisi yapar.
            const revealCircles = newTrail.map((p, i) => {
                const ratio = 1 - i / MAX_TRAIL
                const size = radius * Math.pow(ratio, 1.8)
                return `<circle cx="${p.x}" cy="${p.y}" r="${size}"/>`
            }).join('')

            const applyMask = (el: HTMLElement, url: string) => {
                el.style.maskImage = `url("${url}")`
                el.style.webkitMaskImage = `url("${url}")`
                el.style.maskSize = `${width}px ${height}px`
                el.style.webkitMaskSize = `${width}px ${height}px`
                el.style.maskRepeat = 'no-repeat'
                el.style.webkitMaskRepeat = 'no-repeat'
                el.style.setProperty('mask-mode', 'luminance')
                el.style.setProperty('-webkit-mask-mode', 'luminance')
            }

            // 5. Cover text mask: beyaz zemin + siyah blob → blob olan yerde GİZLE
            if (coverTextRef.current) {
                const coverSvg =
                    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
                    `<rect width="${width}" height="${height}" fill="white"/>` +
                    `<g fill="black">${coverCircles}</g></svg>`
                applyMask(coverTextRef.current, `data:image/svg+xml,${encodeURIComponent(coverSvg)}`)
            }

            // 6. Reveal text mask: siyah zemin + beyaz blob → blob olan yerde GÖSTER
            if (revealTextRef.current) {
                const revealSvg =
                    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
                    `<rect width="${width}" height="${height}" fill="black"/>` +
                    `<g fill="white">${revealCircles}</g></svg>`
                applyMask(revealTextRef.current, `data:image/svg+xml,${encodeURIComponent(revealSvg)}`)
            }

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
        mousePos.current = { x: e.clientX - rect.left, y: e.clientY - rect.top }
    }

    const handleTouchMove = (e: React.TouchEvent) => {
        if (!containerRef.current) return
        const rect = containerRef.current.getBoundingClientRect()
        const t = e.touches[0]
        mousePos.current = { x: t.clientX - rect.left, y: t.clientY - rect.top }
    }

    const textClasses =
        'font-bold text-[5rem] leading-none tracking-normal select-none text-center inline-flex whitespace-pre'
    const textFontStyle: React.CSSProperties = { fontFamily: 'var(--font-sans), sans-serif' }

    // textImage varsa tek bir kez (h1 seviyesinde) uygula
    const getRevealHeadingStyle = (): React.CSSProperties | undefined => {
        if (!textImage) return undefined

        const fallback = segments[0]?.revealColor ?? '#ffffff'
        const fallbackLayer =
            typeof fallback === 'string' && fallback.startsWith('linear-gradient')
                ? fallback
                : `linear-gradient(${fallback}, ${fallback})`
        return {
            backgroundImage: `url('${textImage}'), ${fallbackLayer}`,
            backgroundSize: 'cover, 100% 100%',
            backgroundPosition: 'center center, center center',
            backgroundRepeat: 'no-repeat, no-repeat',
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            color: 'transparent',
        }
    }

    // Reveal katmanındaki segment stilini hesapla
    const getRevealStyle = (seg: TextSegment): React.CSSProperties => {
        if (textImage) return {}

        if (seg.isGradient) {
            return {
                backgroundImage: seg.revealColor,
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
            }
        }

        return { color: seg.revealColor }
    }

    const getCoverStyle = (seg: TextSegment): React.CSSProperties => {
        if (seg.isDefaultGradient) {
            return {
                backgroundImage: seg.defaultColor,
                WebkitBackgroundClip: 'text',
                backgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                color: 'transparent',
            }
        }
        return { color: seg.defaultColor }
    }

    return (
        <section
            ref={containerRef}
            className="relative w-full h-screen overflow-hidden bg-center bg-cover bg-no-repeat"
            style={{ backgroundImage: `url('${revealImage}')` }}
            onMouseMove={handleMouseMove}
            onTouchMove={handleTouchMove}
        >
            {/* SVG gooey filter for canvas */}
            <svg className="absolute w-0 h-0">
                <defs>
                    <filter id="gooey-filter">
                        <feGaussianBlur in="SourceGraphic" stdDeviation="10" result="blur" />
                        <feColorMatrix
                            in="blur"
                            mode="matrix"
                            values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 35 -15"
                        />
                    </filter>
                </defs>
            </svg>

            {/* Canvas — images only */}
            <canvas
                ref={canvasRef}
                className="absolute inset-0 block w-full h-full pointer-events-none z-10"
            />

            {/* -------- TEXT (above canvas, pure DOM) -------- */}
            <div className="absolute inset-0 pointer-events-none z-20">
                {/* Reveal layer — masked: sadece blob olan yerde görünür */}
                <div
                    ref={revealTextRef}
                    className="absolute inset-0 flex items-center justify-center px-4"
                >
                    <h1 className={textClasses} style={{ ...(getRevealHeadingStyle() ?? {}), ...textFontStyle }}>
                        {segments.map((seg, i) => (
                            <span key={i} style={getRevealStyle(seg)}>{seg.text}</span>
                        ))}
                    </h1>
                </div>

                {/* Cover layer — masked: blob olan yerde gizlenir */}
                <div
                    ref={coverTextRef}
                    className="absolute inset-0 flex items-center justify-center px-4"
                >
                    <h1 className={textClasses} style={textFontStyle}>
                        {segments.map((seg, i) => (
                            <span key={i} style={getCoverStyle(seg)}>{seg.text}</span>
                        ))}
                    </h1>
                </div>
            </div>

            {!imagesLoaded && (
                <div className="absolute inset-0 bg-white flex items-center justify-center z-50">
                    <div className="w-12 h-12 border-4 border-gray-800 border-t-transparent rounded-full animate-spin" />
                </div>
            )}
        </section>
    )
}
