# Monocypher 4.0.2

Small cryptography library used for encrypted audio from Android senders (0.9.1): X25519 key
agreement, BLAKE2b key derivation and XChaCha20-Poly1305 packets. See
[app/src/main/cpp/PacketCrypto.h](../../app/src/main/cpp/PacketCrypto.h) and
[docs/PROTOCOL.md](../../docs/PROTOCOL.md#key-encrypted-audio-091).

- Source: https://monocypher.org/download/monocypher-4.0.2.tar.gz (the release tarball; its SHA-512
  matched the one published on monocypher.org), files `src/monocypher.c`, `src/monocypher.h` and
  `LICENCE.md`, copied unmodified
- Licence: dual BSD 2-Clause or CC0 1.0, see [LICENCE.md](LICENCE.md)
- Built into the Android app (`app/src/main/cpp/CMakeLists.txt`), the PC app
  (`desktop/src-tauri/build.rs`) and the C++ test (`tests/packet_crypto_test.cpp`)

SHA-256 of the files here:

```text
afe2b098c8569577a84488e0b98d276d1fba6506adea68bb9241a52111734c59  monocypher.c
f78bb31255cfb7beba66afd2137f5194c8a025cf40488b6cc1e295234d43f374  monocypher.h
5f8360e4c06ddcc584bdb4b210c6af824c4bb301e6a9a521869b6d90795ca4b3  LICENCE.md
```

To update, download a newer release from monocypher.org, check its SHA-512 against the site, copy the
same three files, update the hashes above, and run `tests/packet_crypto_test.cpp` (the libsodium test
vectors must still match).
