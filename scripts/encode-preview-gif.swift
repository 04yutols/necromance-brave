import Foundation
import CoreGraphics
import ImageIO

let manifestURL = URL(fileURLWithPath: CommandLine.arguments[1])
let manifest = try JSONSerialization.jsonObject(with: Data(contentsOf: manifestURL)) as! [String: Any]
var table = (manifest["palette"] as! [Int]).map { UInt8($0) }
let base = CGColorSpace(name: CGColorSpace.sRGB)!
let space = table.withUnsafeBufferPointer { CGColorSpace(indexedBaseSpace: base, last: 255, colorTable: $0.baseAddress!)! }
var results = [[String: Any]]()

for item in manifest["clips"] as! [[String: Any]] {
    let width = item["width"] as! Int, height = item["height"] as! Int
    let frames = item["frames"] as! [[String: Any]]
    let output = URL(fileURLWithPath: item["output"] as! String)
    guard let destination = CGImageDestinationCreateWithURL(output as CFURL, "com.compuserve.gif" as CFString, frames.count, nil) else { fatalError("Cannot create GIF") }
    CGImageDestinationSetProperties(destination, [kCGImagePropertyGIFDictionary: [kCGImagePropertyGIFLoopCount: 0]] as CFDictionary)
    for frame in frames {
        let bytes = try Data(contentsOf: URL(fileURLWithPath: frame["path"] as! String))
        guard bytes.count == width * height else { fatalError("Invalid indexed frame") }
        let provider = CGDataProvider(data: bytes as CFData)!
        let image = CGImage(width: width, height: height, bitsPerComponent: 8, bitsPerPixel: 8, bytesPerRow: width, space: space, bitmapInfo: CGBitmapInfo(rawValue: 0), provider: provider, decode: nil, shouldInterpolate: false, intent: .defaultIntent)!
        let delay = Double(frame["delayCs"] as! Int) / 100.0
        CGImageDestinationAddImage(destination, image, [kCGImagePropertyGIFDictionary: [kCGImagePropertyGIFDelayTime: delay, kCGImagePropertyGIFUnclampedDelayTime: delay]] as CFDictionary)
    }
    guard CGImageDestinationFinalize(destination), let source = CGImageSourceCreateWithURL(output as CFURL, nil), CGImageSourceGetCount(source) == frames.count else { fatalError("GIF verification failed") }
    for index in 0..<frames.count { guard CGImageSourceCreateImageAtIndex(source, index, nil) != nil else { fatalError("Cannot decode GIF frame") } }
    let sample = CGImageSourceCreateImageAtIndex(source, item["sampleFrame"] as! Int, nil)!
    let proof = URL(fileURLWithPath: item["proof"] as! String)
    let png = CGImageDestinationCreateWithURL(proof as CFURL, "public.png" as CFString, 1, nil)!
    CGImageDestinationAddImage(png, sample, nil)
    guard CGImageDestinationFinalize(png) else { fatalError("Cannot save preview proof") }
    results.append(["path": output.path, "frames": frames.count, "width": width, "height": height])
}
let report = try JSONSerialization.data(withJSONObject: results, options: [.sortedKeys])
print(String(data: report, encoding: .utf8)!)
