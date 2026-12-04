use std::path::{Path, PathBuf};

/// The `.c` files of one `VAR = \` list in an upstream libopus makefile fragment.
fn opus_sources(opus: &Path, makefile: &str, var: &str) -> Vec<PathBuf> {
    let text = std::fs::read_to_string(opus.join(makefile)).unwrap_or_else(|_| {
        panic!("third_party/opus is missing: git submodule update --init third_party/opus")
    });
    let mut files = Vec::new();
    let mut active = false;
    for raw in text.lines() {
        let line = raw.trim_end_matches('\r');
        if !active {
            let mut words = line.split_whitespace();
            active = words.next() == Some(var) && words.next() == Some("=");
            continue;
        }
        for word in line.trim_end_matches('\\').split_whitespace() {
            if word.ends_with(".c") {
                files.push(opus.join(word));
            }
        }
        if !line.ends_with('\\') {
            break;
        }
    }
    assert!(!files.is_empty(), "{var} in {makefile}");
    files
}

fn main() {
    let shared = "../../app/src/main/cpp";
    let opus = Path::new("../../third_party/opus");
    let monocypher = Path::new("../../third_party/monocypher");
    // The mixer first: GNU ld resolves static libraries left to right, so libopus and Monocypher
    // (which the mixer and secure.cpp call) must come after it on the link line.
    cc::Build::new()
        .cpp(true)
        .std("c++17")
        .include(shared)
        .include(opus.join("include"))
        .include(monocypher)
        .file("../native/mixer.cpp")
        .file("../native/secure.cpp")
        .compile("karaokelink_desktop_audio");
    // libopus (third_party/opus, a submodule pinned to v1.5.2) for the Opus transport: float build,
    // no SIMD intrinsics or DNN features, the same file lists as its own makefiles.
    let mut build = cc::Build::new();
    build
        .warnings(false)
        // Always optimized: a debug build of libopus is too slow for real-time decoding.
        .opt_level(2)
        .define("OPUS_BUILD", None)
        .define("USE_ALLOCA", None)
        .define("PACKAGE_VERSION", "\"1.5.2\"")
        .include(opus.join("include"))
        .include(opus.join("celt"))
        .include(opus.join("silk"))
        .include(opus.join("silk/float"))
        .include(opus.join("src"))
        .include(opus.join("dnn"));
    if !build.get_compiler().is_like_msvc() {
        build.define("HAVE_LRINTF", None).define("HAVE_LRINT", None);
    }
    for (makefile, var) in [
        ("celt_sources.mk", "CELT_SOURCES"),
        ("silk_sources.mk", "SILK_SOURCES"),
        ("silk_sources.mk", "SILK_SOURCES_FLOAT"),
        ("opus_sources.mk", "OPUS_SOURCES"),
        ("opus_sources.mk", "OPUS_SOURCES_FLOAT"),
    ] {
        build.files(opus_sources(opus, makefile, var));
    }
    build.compile("opus");
    println!("cargo:rerun-if-changed=../../third_party/opus/include/opus.h");
    // Monocypher 4.0.2 (vendored, CC0 / BSD-2-Clause) for the encrypted audio (0.9.1, PacketCrypto.h).
    // Always optimized: it runs for every packet.
    cc::Build::new()
        .warnings(false)
        .opt_level(2)
        .file(monocypher.join("monocypher.c"))
        .compile("monocypher");
    println!("cargo:rerun-if-changed=../../third_party/monocypher/monocypher.c");
    println!("cargo:rerun-if-changed=../native/secure.cpp");
    println!("cargo:rerun-if-changed={shared}/PacketCrypto.h");

    println!("cargo:rerun-if-changed=../native/mixer.cpp");
    println!("cargo:rerun-if-changed={shared}/AudioCore.h");
    println!("cargo:rerun-if-changed={shared}/OpusTransport.h");
    println!("cargo:rerun-if-changed={shared}/PlayoutBuffer.h");
    println!("cargo:rerun-if-changed={shared}/MixerDsp.h");
    println!("cargo:rerun-if-changed={shared}/LatencyProbe.h");
    println!("cargo:rerun-if-changed={shared}/PitchShift.h");
    println!("cargo:rerun-if-changed={shared}/PopFilter.h");
    println!("cargo:rerun-if-changed={shared}/FeedbackSuppressor.h");
    println!("cargo:rerun-if-changed={shared}/AutoLevel.h");
    println!("cargo:rerun-if-changed={shared}/RecordTap.h");
    tauri_build::build();
}
