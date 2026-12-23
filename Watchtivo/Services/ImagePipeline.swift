import UIKit

/// Kleine afbeeldingscache zodat posters niet steeds opnieuw laden tijdens het scrollen.
actor ImagePipeline {
    static let shared = ImagePipeline()

    nonisolated(unsafe) private let memory: NSCache<NSURL, UIImage> = {
        let cache = NSCache<NSURL, UIImage>()
        cache.countLimit = 400
        cache.totalCostLimit = 250 * 1024 * 1024
        return cache
    }()
    private var inflight: [URL: Task<UIImage?, Never>] = [:]

    nonisolated func cached(_ url: URL) -> UIImage? {
        memory.object(forKey: url as NSURL)
    }

    func image(for url: URL) async -> UIImage? {
        if let image = memory.object(forKey: url as NSURL) { return image }
        if let task = inflight[url] { return await task.value }

        let task = Task<UIImage?, Never> {
            var request = URLRequest(url: url)
            request.timeoutInterval = 30
            request.setValue(HTTP.userAgent, forHTTPHeaderField: "User-Agent")
            guard let response = try? await URLSession.shared.data(for: request),
                  let image = UIImage(data: response.0) else { return nil }
            return await image.byPreparingForDisplay() ?? image
        }
        inflight[url] = task
        let image = await task.value
        inflight[url] = nil
        if let image {
            let cost = Int(image.size.width * image.size.height * image.scale * image.scale * 4)
            memory.setObject(image, forKey: url as NSURL, cost: cost)
        }
        return image
    }
}
