import SwiftUI

/**
 * The speaker screen. Priorities, top to bottom, are what a presenter glances
 * for: where am I and how am I doing on time → what do I say → what is next →
 * the big Next button under the thumb.
 *
 * Portrait: stacked. Landscape / iPad: notes left, next + controls right.
 * Clickers: the volume buttons (down = next, up = back) and any Bluetooth
 * presenter remote or keyboard paired to the phone.
 */
struct SpeakerView: View {
    @ObservedObject var relay: RelayClient
    let onLeave: () -> Void

    @StateObject private var volume = VolumeClicker()
    @AppStorage("volumeClicker") private var volumeKeys = true
    @State private var showList = false
    /** Time on the current slide, measured here (the deck does not publish it). */
    @State private var slideEnteredAt = Date()

    private var index: Int { relay.state?.displayIndex ?? 0 }
    private var current: SlideInfo? { relay.meta?.at(index) }
    private var upcoming: SlideInfo? { relay.meta?.at(index + 1) }
    private var total: Int { relay.state?.total ?? max(0, (relay.meta?.slides.count ?? 1) - 1) }

    var body: some View {
        GeometryReader { geo in
            let wide = geo.size.width > geo.size.height && geo.size.width > 600
            // 4 Hz clock for the timers; cheap, and the numbers are derived, never counted.
            TimelineView(.periodic(from: .now, by: 0.25)) { ctx in
                VStack(spacing: 12) {
                    TopBar(relay: relay, index: index, total: total, now: ctx.date, current: current,
                           slideEnteredAt: slideEnteredAt, onLeave: onLeave)
                    if wide {
                        HStack(spacing: 16) {
                            NotesPanel(slide: current).frame(maxWidth: .infinity, maxHeight: .infinity).layoutPriority(1.4)
                            VStack(spacing: 12) {
                                NextCard(next: upcoming)
                                Spacer(minLength: 0)
                                controls
                                NavButtons(prev: goPrev, next: goNext).frame(height: 120)
                            }
                            .frame(maxWidth: geo.size.width * 0.4)
                        }
                    } else {
                        NotesPanel(slide: current).frame(maxWidth: .infinity, maxHeight: .infinity)
                        NextCard(next: upcoming)
                        controls
                        NavButtons(prev: goPrev, next: goNext).frame(height: 132)
                    }
                }
                .padding(16)
            }
        }
        .background(Palette.bg.ignoresSafeArea())
        .overlay(alignment: .top) {
            if relay.state?.blanked == true {
                Text("SCREEN BLANKED").font(.system(size: 12, weight: .bold)).kerning(2).foregroundColor(.black)
                    .padding(.horizontal, 10).padding(.vertical, 3)
                    .background(RoundedRectangle(cornerRadius: 4).fill(Palette.warn))
                    .padding(.top, 4)
            }
        }
        .background(VolumeHUDSuppressor().frame(width: 1, height: 1))
        .background(KeyCatcher(onNext: goNext, onPrev: goPrev, onBlank: toggleBlank).frame(width: 1, height: 1))
        .sheet(isPresented: $showList) {
            if let meta = relay.meta {
                SlideList(meta: meta, index: index) { relay.goTo($0); Haptics.tick(); showList = false }
            }
        }
        .onChange(of: index) { _ in slideEnteredAt = Date() }
        .onAppear {
            volume.onNext = goNext
            volume.onPrev = goPrev
            if volumeKeys { volume.start() }
        }
        .onDisappear { volume.stop() }
        .onChange(of: volumeKeys) { on in if on { volume.start() } else { volume.stop() } }
        .statusBarHidden(true)
    }

    private var controls: some View {
        HStack(spacing: 8) {
            Spacer(minLength: 0)
            let blanked = relay.state?.blanked == true
            Chip(icon: blanked ? "eye" : "eye.slash", label: blanked ? "Show" : "Blank", action: toggleBlank)
            Chip(icon: "list.bullet", label: "All") { showList = true }
            Chip(icon: volumeKeys ? "speaker.wave.2.fill" : "speaker.slash", label: "Keys", tint: volumeKeys ? Palette.accent : Palette.text) {
                volumeKeys.toggle(); Haptics.tick()
            }
            .accessibilityLabel(volumeKeys ? "Volume buttons click: on" : "Volume buttons click: off")
        }
    }

    private func goNext() { relay.next(); Haptics.tick() }
    private func goPrev() { relay.prev(); Haptics.tick() }
    private func toggleBlank() { relay.blank(!(relay.state?.blanked ?? false)); Haptics.tick() }
}

private struct TopBar: View {
    @ObservedObject var relay: RelayClient
    let index: Int
    let total: Int
    let now: Date
    let current: SlideInfo?
    let slideEnteredAt: Date
    let onLeave: () -> Void

    private static let clock: DateFormatter = { let f = DateFormatter(); f.dateFormat = "HH:mm"; return f }()

    var body: some View {
        let isRoom = relay.current?.isRoom == true
        let dot: Color = {
            switch relay.status {
            case .connected: return Palette.ok
            case .noDeck, .connecting: return Palette.warn
            default: return Palette.over
            }
        }()
        let statusText: String? = {
            switch relay.status {
            case .connected: return nil
            case .noDeck: return isRoom ? "Paired — waiting for the deck…" : "Relay up — deck not open?"
            case .connecting: return "Connecting…"
            default: return "Disconnected"
            }
        }()
        let onSlideMs = now.timeIntervalSince(slideEnteredAt) * 1000
        let budgetMs = Double(current?.durationSec ?? 0) * 1000
        let slideColor: Color = budgetMs == 0 ? Palette.secondary
            : onSlideMs > budgetMs * 1.5 ? Palette.over
            : onSlideMs > budgetMs ? Palette.warn : Palette.secondary
        let nowMs = now.timeIntervalSince1970 * 1000

        HStack(spacing: 10) {
            Circle().fill(dot).frame(width: 10, height: 10)
            VStack(alignment: .leading, spacing: 2) {
                // Same numbering as the deck's own counter (cover = 1).
                Text(relay.state == nil ? "— / —" : "\(index + 1) / \(total)")
                    .font(.system(size: 20, weight: .semibold)).foregroundColor(Palette.text).lineLimit(1)
                Text(statusText ?? (current?.chapter ?? " "))
                    .font(.system(size: 13)).foregroundColor(statusText != nil ? Palette.warn : Palette.muted).lineLimit(1)
            }
            Spacer(minLength: 4)
            // Timer controls: bare icons beside the clock, no button shape.
            let running = relay.state?.running == true
            HStack(spacing: 2) {
                TimerIcon(system: running ? "pause.fill" : "play.fill", label: running ? "Pause timer" : "Start timer") {
                    relay.timer(running ? "pause" : "start"); Haptics.tick()
                }
                TimerIcon(system: "arrow.counterclockwise", label: "Reset timer") { relay.timer("reset"); Haptics.tick() }
            }
            VStack(alignment: .trailing, spacing: 2) {
                Text(relay.state.map { formatElapsed($0.elapsedMs(nowMs)) } ?? "--:--")
                    .font(.system(size: 30, weight: .medium).monospacedDigit())
                    .foregroundColor(relay.state?.running == true ? Palette.text : Palette.muted)
                Text("slide \(formatElapsed(onSlideMs))" + (current?.durationSec.map { " / ~\(formatElapsed(Double($0) * 1000))" } ?? "")
                     + "  ·  " + Self.clock.string(from: now))
                    .font(.system(size: 13).monospacedDigit()).foregroundColor(slideColor).lineLimit(1)
            }
            Button(action: onLeave) {
                Image(systemName: "xmark").font(.system(size: 17, weight: .semibold)).foregroundColor(Palette.secondary)
                    .frame(width: 44, height: 44).background(Circle().fill(Palette.raised))
            }
            .accessibilityLabel("Disconnect")
        }
    }
}

/** A small icon-only control: full 36 pt hit area, no visible button shape. */
private struct TimerIcon: View {
    let system: String
    let label: String
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Image(systemName: system).font(.system(size: 15, weight: .semibold)).foregroundColor(Palette.secondary)
                .frame(width: 36, height: 36).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
    }
}

/** Renders the house note format: **title**, • bullets, “quoted line”, ~time. */
private struct NotesPanel: View {
    let slide: SlideInfo?

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    Text(slide?.label ?? "Waiting for the deck…").id("top")
                        .font(.system(size: 14, weight: .semibold)).kerning(1).foregroundColor(Palette.secondary)
                        .padding(.bottom, 10)
                    let notes = (slide?.notes ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                    if notes.isEmpty {
                        Text("No notes for this slide.").font(.system(size: 20)).foregroundColor(Palette.muted)
                    } else {
                        ForEach(Array(notes.components(separatedBy: "\n").enumerated()), id: \.offset) { item in
                            line(item.element.trimmingCharacters(in: .whitespaces))
                        }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(20)
            }
            .onChange(of: slide?.id) { _ in proxy.scrollTo("top", anchor: .top) }
        }
        .background(RoundedRectangle(cornerRadius: 16).fill(Palette.surface))
    }

    @ViewBuilder private func line(_ line: String) -> some View {
        if line.isEmpty {
            Spacer().frame(height: 10)
        } else if line.hasPrefix("**") && line.hasSuffix("**") && line.count > 4 {
            Text(String(line.dropFirst(2).dropLast(2))).font(.system(size: 28, weight: .bold)).foregroundColor(Palette.text)
        } else if line.hasPrefix("•") || line.hasPrefix("- ") {
            let body = line.hasPrefix("•") ? String(line.dropFirst()) : String(line.dropFirst(2))
            HStack(alignment: .firstTextBaseline, spacing: 0) {
                Text("•").font(.system(size: 24)).foregroundColor(Palette.accent).frame(width: 22, alignment: .leading)
                inline(body.trimmingCharacters(in: .whitespaces)).font(.system(size: 24)).foregroundColor(Palette.text)
            }
            .padding(.vertical, 3)
        } else if line.hasPrefix("“") || line.hasPrefix("\"") {
            Text(line).font(.system(size: 22).italic()).foregroundColor(Palette.accent)
        } else if line.hasPrefix("~") {
            Text(line).font(.system(size: 16)).foregroundColor(Palette.muted)
        } else {
            inline(line).font(.system(size: 22)).foregroundColor(Palette.text)
        }
    }

    /** **bold** inside a line. */
    private func inline(_ text: String) -> Text {
        text.components(separatedBy: "**").enumerated().reduce(Text("")) { acc, part in
            acc + (part.offset % 2 == 1 ? Text(part.element).bold() : Text(part.element))
        }
    }
}

private struct NextCard: View {
    let next: SlideInfo?
    var body: some View {
        HStack(spacing: 14) {
            Text("NEXT").font(.system(size: 12, weight: .bold)).kerning(2).foregroundColor(Palette.muted)
            Text(next?.label ?? "End of deck").font(.system(size: 18))
                .foregroundColor(next == nil ? Palette.muted : Palette.text).lineLimit(1)
                .frame(maxWidth: .infinity, alignment: .leading)
            if let chapter = next?.chapter { Text(chapter).font(.system(size: 13)).foregroundColor(Palette.muted).lineLimit(1) }
        }
        .padding(.horizontal, 16).padding(.vertical, 12)
        .background(RoundedRectangle(cornerRadius: 14).fill(Palette.raised))
    }
}

private struct Chip: View {
    let icon: String
    let label: String
    var tint: Color = Palette.text
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 4) {
                Image(systemName: icon).font(.system(size: 15))
                Text(label).font(.system(size: 13)).lineLimit(1).fixedSize()
            }
            .foregroundColor(tint)
            .padding(.horizontal, 8).padding(.vertical, 10)
            .background(RoundedRectangle(cornerRadius: 12).fill(Palette.raised))
        }
    }
}

/** Back is narrow, Next is wide and under the thumb: the asymmetric clicker. */
private struct NavButtons: View {
    let prev: () -> Void
    let next: () -> Void
    var body: some View {
        GeometryReader { geo in
            let gap: CGFloat = 10
            let unit = (geo.size.width - gap) / 3.4
            HStack(spacing: gap) {
                Button(action: prev) {
                    Image(systemName: "arrow.left").font(.system(size: 32, weight: .semibold)).foregroundColor(Palette.text)
                        .frame(width: unit, height: geo.size.height)
                        .background(RoundedRectangle(cornerRadius: 20).fill(Palette.raised))
                }
                .accessibilityLabel("Back")
                Button(action: next) {
                    HStack(spacing: 10) {
                        Text("Next").font(.system(size: 26, weight: .semibold))
                        Image(systemName: "arrow.right").font(.system(size: 28, weight: .semibold))
                    }
                    .foregroundColor(.white)
                    .frame(width: unit * 2.4, height: geo.size.height)
                    .background(RoundedRectangle(cornerRadius: 20).fill(Palette.accent))
                }
            }
        }
    }
}

private struct SlideList: View {
    let meta: DeckMeta
    let index: Int
    let onPick: (Int) -> Void
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationView {
            ScrollViewReader { proxy in
                List(meta.slides) { s in
                    Button { onPick(s.index) } label: {
                        HStack(spacing: 12) {
                            Text("\(s.index + 1)").font(.system(size: 15).monospacedDigit()).foregroundColor(Palette.muted)
                                .frame(width: 32, alignment: .trailing)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(s.label).foregroundColor(Palette.text).lineLimit(1)
                                if let c = s.chapter { Text(c).font(.system(size: 13)).foregroundColor(Palette.muted) }
                            }
                        }
                    }
                    .id(s.index)
                    .listRowBackground(s.index == index ? Palette.accent.opacity(0.3) : Palette.surface)
                }
                .listStyle(.plain)
                .onAppear { proxy.scrollTo(index, anchor: .center) }
            }
            .background(Palette.bg)
            .navigationTitle(meta.title.isEmpty ? "Slides" : meta.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Close") { dismiss() } } }
        }
        .preferredColorScheme(.dark)
    }
}
