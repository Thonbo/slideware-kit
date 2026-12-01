import java.util.Properties

// Pairing backend defaults (optional): speaker-app/pairing.properties, see pairing.properties.example.
// Without it the app learns the backend from the deck's QR code.
val pairing = Properties().apply {
    rootProject.file("pairing.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) }
}
fun pairing(key: String) = pairing.getProperty(key) ?: System.getenv(key) ?: ""

// Release signing (optional): speaker-app/signing.properties (git-ignored, see signing.properties.example)
// or the same names as env vars. Without them the release APK is signed with the debug key.
val signing = Properties().apply {
    rootProject.file("signing.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) }
}
fun signing(key: String): String? = signing.getProperty(key) ?: System.getenv(key)
val releaseStore = signing("SLIDEWARE_KEYSTORE")?.takeIf { it.isNotBlank() }

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.thonbo.slideware.speaker"
    compileSdk = 33

    defaultConfig {
        applicationId = "com.thonbo.slideware.speaker"
        minSdk = 26
        targetSdk = 33
        versionCode = 1
        versionName = "0.1.0"
        buildConfigField("String", "PAIR_SUPABASE_URL", "\"${pairing("PAIR_SUPABASE_URL")}\"")
        buildConfigField("String", "PAIR_SUPABASE_KEY", "\"${pairing("PAIR_SUPABASE_KEY")}\"")
        buildConfigField("String", "PAIR_LINK_HOST", "\"${pairing("PAIR_LINK_HOST")}\"")
        manifestPlaceholders["pairLinkHost"] = pairing("PAIR_LINK_HOST").ifEmpty { "pair.invalid" }
    }

    signingConfigs {
        if (releaseStore != null) create("release") {
            storeFile = file(releaseStore)
            storePassword = signing("SLIDEWARE_KEYSTORE_PASSWORD")
            keyAlias = signing("SLIDEWARE_KEY_ALIAS")
            keyPassword = signing("SLIDEWARE_KEY_PASSWORD")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }
    kotlinOptions { jvmTarget = "11" }
    buildFeatures { compose = true }
    composeOptions { kotlinCompilerExtensionVersion = "1.4.3" }
    packagingOptions { resources.excludes += "/META-INF/{AL2.0,LGPL2.1}" }
}

dependencies {
    val bom = platform("androidx.compose:compose-bom:2023.03.00")
    implementation(bom)
    implementation("androidx.core:core-ktx:1.10.1")
    implementation("androidx.activity:activity-compose:1.7.2")
    implementation("androidx.fragment:fragment-ktx:1.6.1") // registerForActivityResult needs Fragment 1.3+ (lint blocks release otherwise)
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.6.1")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.6.1")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("com.squareup.okhttp3:okhttp:4.11.0")
    implementation("androidx.webkit:webkit:1.7.0")
    implementation("androidx.media:media:1.6.0")
    implementation("org.json:json:20230618")
    // In-app QR scanning on the connect screen: CameraX + ML Kit's bundled barcode model (works offline).
    implementation("androidx.camera:camera-camera2:1.2.3")
    implementation("androidx.camera:camera-lifecycle:1.2.3")
    implementation("androidx.camera:camera-view:1.2.3")
    implementation("com.google.mlkit:barcode-scanning:17.1.0")
    // Encodes the direct-link answer as a QR for the laptop's webcam (core only, no Android UI).
    implementation("com.google.zxing:core:3.5.2")
}
