import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("rust")
}

val tauriProperties = Properties().apply {
    val propFile = file("tauri.properties")
    if (propFile.exists()) {
        propFile.inputStream().use { load(it) }
    }
}

val play = System.getenv("PLETHORA_DISTRIBUTION") == "android-play"
val unsignedQa = System.getenv("PLETHORA_UNSIGNED_PLAY_QA") == "1"
check(!unsignedQa || play) { "Unsigned QA is Play-only" }
check(play == (System.getenv("PLETHORA_BUILD_PROFILE") == "store")) {
    "Play requires matching android-play and store settings"
}

// Check resolved tasks too, including abbreviated and composite Gradle invocations.
gradle.taskGraph.whenReady {
    allTasks.filter { it.project == project }.forEach { task ->
        if (task.name.matches(Regex("(bundle|sign|package).*Release(Bundle)?")) &&
            (task.name.startsWith("bundle") || task.name.endsWith("Bundle"))) {
            check(play) { "Release AAB requires android-play. Use assemble for independent APKs." }
        }
        if (play && task.name.contains("Debug") && !task.name.contains("Release")) {
            error("No debug tasks in Play builds: ${task.name}")
        }
    }
}

android {
    if (play) {
        sourceSets.getByName("release").manifest.srcFile("src/play/AndroidManifest.xml")
        check(System.getenv("PLETHORA_TAURI") == "1" && tauriProperties.containsKey("tauri.android.versionCode")
            && tauriProperties.containsKey("tauri.android.versionName")) { "Missing Play build metadata" }
        check(providers.gradleProperty("plethoraNativeBackEnabled").orNull == "true" &&
            listOf("plethoraStartupBench", "plethoraStartupTraceStacks").none {
                providers.gradleProperty(it).orNull?.toBoolean() == true
            }) { "Play requires native Back and production settings" }
    }
    compileSdk = 36
    // Pin the NDK version to match what's installed locally
    // (/opt/homebrew/share/android-commandlinetools/ndk/27.2.12479018). Without
    // this, AGP defaults android.ndkVersion to a different patch (e.g.
    // 27.0.12077973) and the build fails with [CXX1104].
    ndkVersion = "27.2.12479018"
    namespace = "com.plethora.app"
    defaultConfig {
        // Debug acceptance APKs use native Back by default. Release packaging
        // remains gated until physical acceptance is recorded; explicit true
        // enables an internal release/R8 acceptance APK, false is diagnostic rollback.
        val nativeBackOverride = providers.gradleProperty("plethoraNativeBackEnabled")
        buildConfigField("boolean", "NATIVE_BACK_ENABLED", nativeBackOverride.orElse("false").get())
        manifestPlaceholders["usesCleartextTraffic"] = (!play).toString()
        applicationId = "com.plethora.app"
        // Disposable release measurement profile. Never install/seed over the
        // production package; JNI classes keep the original namespace.
        val startupBench = providers.gradleProperty("plethoraStartupBench").orElse("false").get().toBoolean()
        if (startupBench) applicationIdSuffix = ".startupbench"
        buildConfigField("boolean", "STARTUP_BENCH", startupBench.toString())
        buildConfigField("boolean", "STARTUP_TRACE_STACKS", providers.gradleProperty("plethoraStartupTraceStacks").orElse("false").get().toBoolean().toString())
        // ML Kit GenAI libs (genai-image-description, genai-summarization,
        // genai-prompt, genai-speech-recognition) require minSdk 26.
        minSdk = 26
        targetSdk = 36
        versionCode = tauriProperties.getProperty("tauri.android.versionCode", "1").toInt()
        versionName = tauriProperties.getProperty("tauri.android.versionName", "1.0")
    }
    // Release signing credentials are NEVER committed. Resolution order:
    // 1. keystore.properties next to this file (gitignored; see
    //    keystore.properties.example), 2. PLETHORA_KEYSTORE* environment
    //    variables, 3. fall back to the debug keystore so local builds keep
    //    working without any secrets.
    val keystoreProperties = Properties().apply {
        val propFile = file("keystore.properties")
        if (!play && propFile.exists()) {
            propFile.inputStream().use { load(it) }
        }
    }
    val releaseKeystorePath = keystoreProperties.getProperty("storeFile")
        ?: System.getenv("PLETHORA_KEYSTORE_FILE")
    val releaseKeystorePassword = keystoreProperties.getProperty("storePassword")
        ?: System.getenv("PLETHORA_KEYSTORE_PASSWORD")
    val releaseKeyAlias = keystoreProperties.getProperty("keyAlias")
        ?: System.getenv("PLETHORA_KEYSTORE_ALIAS")
    val releaseKeyPassword = keystoreProperties.getProperty("keyPassword")
        ?: System.getenv("PLETHORA_KEYSTORE_KEY_PASSWORD")
    val hasReleaseCredentials = listOf(
        releaseKeystorePath,
        releaseKeystorePassword,
        releaseKeyAlias,
        releaseKeyPassword,
    ).all { !it.isNullOrBlank() } && file(releaseKeystorePath).exists()

    if (play && !unsignedQa) {
        check(hasReleaseCredentials && !releaseKeyAlias.equals("androiddebugkey", true)
            && file(requireNotNull(releaseKeystorePath)).canonicalFile.name != "debug.keystore") {
            "Play requires a production upload key, debug signing is forbidden"
        }
    }

    signingConfigs {
        create("release") {
            if (unsignedQa) {
                // No credential or debug-key fallback for inspection-only builds.
            } else if (hasReleaseCredentials) {
                storeFile = file(releaseKeystorePath)
                storePassword = releaseKeystorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            } else {
                // No secrets configured (local dev build): sign with the
                // debug key so the build succeeds. CI release builds either
                // inject the properties or sign the APK in a later step
                // (mobile-build.yml signs via apksigner).
                storeFile = file("${System.getProperty("user.home")}/.android/debug.keystore")
                storePassword = "android"
                keyAlias = "androiddebugkey"
                keyPassword = "android"
            }
        }
    }
    packaging {
        jniLibs {
            useLegacyPackaging = true
        }
    }
    buildTypes {
        getByName("debug") {
            manifestPlaceholders["usesCleartextTraffic"] = "true"
            buildConfigField("boolean", "NATIVE_BACK_ENABLED", providers.gradleProperty("plethoraNativeBackEnabled").orElse("true").get())
            isDebuggable = true
            isJniDebuggable = true
            isMinifyEnabled = false
            packaging {                jniLibs.keepDebugSymbols.add("*/arm64-v8a/*.so")
                jniLibs.keepDebugSymbols.add("*/armeabi-v7a/*.so")
                jniLibs.keepDebugSymbols.add("*/x86/*.so")
                jniLibs.keepDebugSymbols.add("*/x86_64/*.so")
            }
        }
        getByName("release") {
            isMinifyEnabled = true
            signingConfig = if (unsignedQa) null else signingConfigs.getByName("release")
            proguardFiles(
                *fileTree(".") { include("**/*.pro") }
                    .plus(getDefaultProguardFile("proguard-android-optimize.txt"))
                    .toList().toTypedArray()
            )
        }
    }
    kotlinOptions {
        jvmTarget = "1.8"
    }
    buildFeatures {
        buildConfig = true
    }
}

rust {
    rootDirRel = "../../../"
}

dependencies {
    implementation("androidx.webkit:webkit:1.14.0")
    implementation("androidx.appcompat:appcompat:1.7.1")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("com.google.android.material:material:1.12.0")
    testImplementation("junit:junit:4.13.2")
    androidTestImplementation("androidx.test.ext:junit:1.1.4")
    androidTestImplementation("androidx.test.espresso:espresso-core:3.5.0")
}

apply(from = "tauri.build.gradle.kts")

// Tauri generates plugin dependencies from Cargo metadata even when Rust
// registration is cfg-gated. Keep these modules out of the Play package.
if (play) {
    configurations.getByName("implementation").dependencies.removeAll {
        it.name in setOf("plethora-playbilling", "tauri-plugin-shell")
    }
    configurations.matching { it.name.endsWith("ReleaseRuntimeClasspath") }.configureEach {
        resolutionStrategy.eachDependency {
            check(requested.group != "com.android.billingclient") {
                "Unqualified billing dependency in Play runtime"
            }
        }
    }
}

// An ordinary release must never silently package the known disabled Back path.
// Remove this gate only after recording the mandatory physical-device matrix.
tasks.configureEach {
    if (name.matches(Regex("pre.*ReleaseBuild"))) {
        doFirst {
            val override = providers.gradleProperty("plethoraNativeBackEnabled").orNull
            check(override == "true" || override == "false") {
                "Native Android Back physical acceptance is outstanding. Build an internal acceptance APK with -PplethoraNativeBackEnabled=true, or an explicit diagnostic rollback with false; production rollout remains gated."
            }
        }
    }
}
