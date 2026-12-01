plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

/** Bundles the repository CHANGELOG.md as an APK asset for the in-app version history. */
abstract class BundleChangelog : DefaultTask() {
    @get:InputFile @get:PathSensitive(PathSensitivity.NONE) abstract val changelog: RegularFileProperty
    @get:OutputDirectory abstract val outputDirectory: DirectoryProperty
    @TaskAction fun bundle() {
        val output = outputDirectory.get().asFile
        output.deleteRecursively(); output.mkdirs()
        changelog.get().asFile.copyTo(output.resolve("CHANGELOG.md"), overwrite = true)
    }
}
val distributionVersion = providers.gradleProperty("releaseVersionName").orElse(providers.gradleProperty("appVersion")).get()
val versionParts = distributionVersion.split('.').map { it.toInt() }
val distributionCode = versionParts[0] * 1_000_000 + versionParts[1] * 1000 + versionParts[2]
/**
 * Build time shown for the running version in the version history: `-PbuildTime=<ISO-8601>` (the
 * release workflow passes the commit time), else the commit time of HEAD (`git log -1 --format=%cI`),
 * so repeated builds of one commit get the same value; empty (no time shown) without git.
 */
val buildTime: String = (providers.gradleProperty("buildTime").orNull ?: runCatching {
    providers.exec { commandLine("git", "log", "-1", "--format=%cI"); isIgnoreExitValue = true }.standardOutput.asText.get()
}.getOrNull()).orEmpty().trim().takeIf { Regex("""\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?\s*(Z|[+-]\d{2}:?\d{2})""").matches(it) }.orEmpty()
android {
    namespace = "com.karaokelink"
    compileSdk = 35
    ndkVersion = "27.0.12077973"
    val releaseKey = System.getenv("KARAOKELINK_KEYSTORE_PATH")
    if (!releaseKey.isNullOrBlank()) {
        val distribution = signingConfigs.create("distribution") {
            storeFile = file(releaseKey)
            storePassword = System.getenv("KARAOKELINK_KEYSTORE_PASSWORD")
            keyAlias = System.getenv("KARAOKELINK_KEY_ALIAS")
            keyPassword = System.getenv("KARAOKELINK_KEY_PASSWORD")
        }
        buildTypes.getByName("release").signingConfig = distribution
    }
    defaultConfig {
        applicationId = "com.karaokelink"
        minSdk = 28
        targetSdk = 35
        versionCode = providers.gradleProperty("releaseVersionCode").orNull?.toInt() ?: distributionCode
        versionName = distributionVersion
        buildConfigField("String", "BUILD_TIME", "\"$buildTime\"")
        ndk { abiFilters += listOf("arm64-v8a", "armeabi-v7a", "x86_64") }
        externalNativeBuild { cmake { arguments += "-DANDROID_STL=c++_shared"; cppFlags += listOf("-std=c++17", "-Wall", "-Wextra") } }
    }
    buildFeatures { prefab = true; compose = true; buildConfig = true }
    testOptions {
        unitTests.isIncludeAndroidResources = true
        unitTests.all {
            it.jvmArgs(
                "--add-opens=java.base/java.lang=ALL-UNNAMED",
                "--add-opens=java.base/java.util=ALL-UNNAMED",
                "--add-opens=java.base/java.io=ALL-UNNAMED",
                "--add-opens=java.base/java.net=ALL-UNNAMED",
                "--add-opens=java.base/java.security=ALL-UNNAMED",
                "--add-opens=java.base/java.text=ALL-UNNAMED",
                "--add-opens=java.base/jdk.internal.access=ALL-UNNAMED",
                "--add-opens=java.desktop/java.awt.font=ALL-UNNAMED",
                "--add-opens=jdk.compiler/com.sun.tools.javac.api=ALL-UNNAMED"
            )
        }
    }
    externalNativeBuild { cmake { path = file("src/main/cpp/CMakeLists.txt"); version = "3.22.1" } }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
androidComponents {
    onVariants { variant ->
        val bundle = tasks.register<BundleChangelog>("bundle${variant.name.replaceFirstChar { it.uppercase() }}Changelog") {
            changelog.set(rootProject.layout.projectDirectory.file("CHANGELOG.md"))
        }
        variant.sources.assets?.addGeneratedSourceDirectory(bundle, BundleChangelog::outputDirectory)
    }
}
dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2025.05.01")
    implementation(composeBom)
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")
    implementation("com.google.oboe:oboe:1.9.3")
    implementation("com.google.zxing:core:3.5.4")
    // "Scan QR code" on senders: CameraX preview + frame analysis, decoded offline with zxing core.
    // No camera-view: it pulls AppCompat and camera-video; the preview is a TextureView (QrCamera.kt).
    val camerax = "1.4.2"
    implementation("androidx.camera:camera-camera2:$camerax")
    implementation("androidx.camera:camera-lifecycle:$camerax")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
    testImplementation(composeBom)
    testImplementation("androidx.compose.ui:ui-test-junit4")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.18")
}