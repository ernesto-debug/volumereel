// Reads image paths from stdin (one per line), prints one JSON line per image:
// {"path": ..., "w": W, "h": H, "lines": [{"t": text, "c": confidence, "x": minX, "y": minY(top-origin), "bw": width, "bh": height}]}
import Foundation
import Vision
import AppKit

func ocr(_ path: String) -> [String: Any] {
    guard let img = NSImage(contentsOfFile: path),
          let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
        return ["path": path, "error": "unreadable"]
    }
    let req = VNRecognizeTextRequest()
    req.recognitionLevel = .accurate
    req.usesLanguageCorrection = true
    req.recognitionLanguages = ["en-US"]
    let handler = VNImageRequestHandler(cgImage: cg, options: [:])
    do { try handler.perform([req]) } catch { return ["path": path, "error": "\(error)"] }
    var lines: [[String: Any]] = []
    for obs in (req.results ?? []) {
        guard let top = obs.topCandidates(1).first else { continue }
        let b = obs.boundingBox
        lines.append(["t": top.string, "c": top.confidence, "x": b.minX, "y": 1 - b.maxY, "bw": b.width, "bh": b.height])
    }
    return ["path": path, "w": cg.width, "h": cg.height, "lines": lines]
}

while let line = readLine() {
    let p = line.trimmingCharacters(in: .whitespaces)
    if p.isEmpty { continue }
    let r = ocr(p)
    if let d = try? JSONSerialization.data(withJSONObject: r), let s = String(data: d, encoding: .utf8) {
        print(s)
        fflush(stdout)
    }
}
