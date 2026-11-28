// Pinned to a toolchain that builds on JDK 11 (what this Mac has).
// Upgrading to AGP 8.x needs JDK 17 — Android Studio's bundled JBR is fine.
plugins {
    id("com.android.application") version "7.4.2" apply false
    id("org.jetbrains.kotlin.android") version "1.8.10" apply false
}
