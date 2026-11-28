import SwiftUI

/**
 * Dark, low-glare: the phone is lit in a dark room and must not light the
 * presenter's face. One accent (the deck violet) for the primary action.
 * Same palette as the Android app (speaker-app/.../ui/Theme.kt).
 */
enum Palette {
    static let bg = Color(hex: 0x0E0E10)
    static let surface = Color(hex: 0x18181C)
    static let raised = Color(hex: 0x232329)
    static let text = Color(hex: 0xF0ECE8)
    static let secondary = Color(hex: 0xA8A29A)
    static let muted = Color(hex: 0x6B6560)
    static let accent = Color(hex: 0x8B5CF6)
    static let warn = Color(hex: 0xF59E0B)
    static let over = Color(hex: 0xEF4444)
    static let ok = Color(hex: 0x22C55E)
}

extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
    }
}
