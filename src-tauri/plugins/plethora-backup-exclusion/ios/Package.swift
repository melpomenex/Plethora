// swift-tools-version:5.5
// Copyright 2026 Plethora
// SPDX-License-Identifier: Apache-2.0

import PackageDescription

let package = Package(
  name: "plethora-backup-exclusion",
  platforms: [
    .macOS(.v10_13),
    .iOS(.v14),
  ],
  products: [
    .library(
      name: "plethora-backup-exclusion",
      type: .static,
      targets: ["plethora-backup-exclusion"]
    )
  ],
  dependencies: [
    .package(name: "Tauri", path: "../.tauri/tauri-api")
  ],
  targets: [
    .target(
      name: "plethora-backup-exclusion",
      dependencies: [
        .byName(name: "Tauri")
      ],
      path: "Sources")
  ]
)
