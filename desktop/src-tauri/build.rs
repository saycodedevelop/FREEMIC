fn main() {
    let shared = "../../app/src/main/cpp";
    cc::Build::new()
        .cpp(true)
        .std("c++17")
        .include(shared)
        .file("../native/mixer.cpp")
        .compile("karaokelink_desktop_audio");
    println!("cargo:rerun-if-changed=../native/mixer.cpp");
    println!("cargo:rerun-if-changed={shared}/AudioCore.h");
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
