// Regenerate the launcher and Apple Touch icons on macOS: swift scripts/make-icons.swift
import AppKit

let icons = URL(fileURLWithPath: #filePath)
    .deletingLastPathComponent()
    .deletingLastPathComponent()
    .appendingPathComponent("static/icons", isDirectory: true)
let source = icons.appendingPathComponent("icon-dark.svg")
let background = NSColor(srgbRed: 24.0 / 255, green: 24.0 / 255, blue: 29.0 / 255, alpha: 1)

guard let fox = NSImage(contentsOf: source) else {
    fatalError("Could not load \(source.path)")
}

for size in [180, 192, 512] {
    guard let bitmap = NSBitmapImageRep(
        bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8,
        samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
        bytesPerRow: 0, bitsPerPixel: 0
    ), let context = NSGraphicsContext(bitmapImageRep: bitmap) else {
        fatalError("Could not create a \(size) px image")
    }

    let bounds = NSRect(x: 0, y: 0, width: size, height: size)
    // Fit the square artwork inside the circular safe zone of maskable icons.
    let mark = bounds.insetBy(dx: bounds.width * 0.22, dy: bounds.height * 0.22)
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = context
    background.setFill()
    bounds.fill()
    fox.draw(in: mark)
    NSGraphicsContext.restoreGraphicsState()

    guard let png = bitmap.representation(using: .png, properties: [:]) else {
        fatalError("Could not encode the \(size) px icon")
    }
    try png.write(to: icons.appendingPathComponent("icon-\(size).png"), options: .atomic)
}
