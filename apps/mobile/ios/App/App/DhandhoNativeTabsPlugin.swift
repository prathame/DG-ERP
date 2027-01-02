import Capacitor
import UIKit

@objc(DhandhoNativeTabsPlugin)
public final class DhandhoNativeTabsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "DhandhoNativeTabsPlugin"
    public let jsName = "DhandhoNativeTabs"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setItems", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setSelectedTab", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setAppearance", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setVisible", returnType: CAPPluginReturnPromise),
    ]

    private weak var hostViewController: UIViewController?
    private var tabController: DhandhoTabBarController?
    private var heightConstraint: NSLayoutConstraint?
    private var darkMode = false
    private var tintColor = UIColor(hex: "#F27D26")

    @objc func setItems(_ call: CAPPluginCall) {
        let descriptors = (call.getArray("items") ?? []).compactMap { value -> NativeTabDescriptor? in
            guard
                let item = value as? [String: Any],
                let id = item["id"] as? String,
                let label = item["label"] as? String,
                let icon = item["icon"] as? String
            else { return nil }
            return NativeTabDescriptor(id: id, label: label, icon: icon)
        }
        let selectedId = call.getString("selectedId") ?? descriptors.first?.id ?? ""

        DispatchQueue.main.async { [weak self] in
            guard let self, let controller = self.ensureTabController() else {
                call.reject("Native tab bar is unavailable")
                return
            }
            controller.configure(items: descriptors, selectedId: selectedId)
            if descriptors.isEmpty { controller.view.isHidden = true }
            self.updateHeight()
            call.resolve()
        }
    }

    @objc func setSelectedTab(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? ""
        DispatchQueue.main.async { [weak self] in
            self?.tabController?.select(id: id)
            call.resolve()
        }
    }

    @objc func setAppearance(_ call: CAPPluginCall) {
        darkMode = call.getBool("darkMode") ?? false
        tintColor = UIColor(hex: call.getString("tintColor") ?? "#F27D26")
        DispatchQueue.main.async { [weak self] in
            guard let self, let controller = self.tabController else {
                call.resolve()
                return
            }
            controller.applyAppearance(darkMode: self.darkMode, tintColor: self.tintColor)
            call.resolve()
        }
    }

    @objc func setVisible(_ call: CAPPluginCall) {
        let visible = call.getBool("visible") ?? false
        DispatchQueue.main.async { [weak self] in
            self?.tabController?.view.isHidden = !visible
            call.resolve()
        }
    }

    private func ensureTabController() -> DhandhoTabBarController? {
        if let tabController { return tabController }
        guard let host = bridge?.viewController else { return nil }

        let controller = DhandhoTabBarController()
        controller.onSelectId = { [weak self] id in
            self?.notifyListeners("tabSelected", data: ["id": id])
        }
        host.addChild(controller)
        controller.view.isHidden = true
        host.view.addSubview(controller.view)
        controller.view.translatesAutoresizingMaskIntoConstraints = false
        let height = controller.view.heightAnchor.constraint(equalToConstant: 56)
        NSLayoutConstraint.activate([
            controller.view.leadingAnchor.constraint(equalTo: host.view.leadingAnchor),
            controller.view.trailingAnchor.constraint(equalTo: host.view.trailingAnchor),
            controller.view.bottomAnchor.constraint(equalTo: host.view.bottomAnchor),
            height,
        ])
        controller.didMove(toParent: host)
        controller.applyAppearance(darkMode: darkMode, tintColor: tintColor)

        hostViewController = host
        tabController = controller
        heightConstraint = height
        updateHeight()
        return controller
    }

    private func updateHeight() {
        guard let host = hostViewController else { return }
        heightConstraint?.constant = 56 + host.view.safeAreaInsets.bottom
        host.view.setNeedsLayout()
    }
}

private struct NativeTabDescriptor {
    let id: String
    let label: String
    let icon: String
}

private final class DhandhoTabBarController: UITabBarController, UITabBarControllerDelegate {
    private var ids: [String] = []
    private var applyingSelection = false
    var onSelectId: ((String) -> Void)?

    override func viewDidLoad() {
        super.viewDidLoad()
        delegate = self
        view.backgroundColor = .clear
        tabBar.isTranslucent = true
    }

    func configure(items: [NativeTabDescriptor], selectedId: String) {
        ids = items.map(\.id)
        viewControllers = items.map { item in
            let content = UIViewController()
            content.view.backgroundColor = .clear
            content.view.isUserInteractionEnabled = false
            let image = UIImage(systemName: item.icon) ?? UIImage(systemName: fallbackSymbol(for: item.id))
            content.tabBarItem = UITabBarItem(
                title: item.label,
                image: image,
                selectedImage: image
            )
            content.tabBarItem.accessibilityLabel = item.label
            return content
        }
        select(id: selectedId)
    }

    private func fallbackSymbol(for id: String) -> String {
        switch id {
        case "analytics": return "chart.bar"
        case "masters": return "person.2"
        case "invoices", "quotations": return "doc.text"
        case "distribution", "inventory": return "shippingbox"
        case "finance": return "creditcard"
        case "settings": return "gear"
        default: return "ellipsis"
        }
    }

    func select(id: String) {
        guard let index = ids.firstIndex(of: id), let controllers = viewControllers, controllers.indices.contains(index) else {
            return
        }
        applyingSelection = true
        selectedViewController = controllers[index]
        applyingSelection = false
    }

    func applyAppearance(darkMode: Bool, tintColor: UIColor) {
        overrideUserInterfaceStyle = darkMode ? .dark : .light
        tabBar.tintColor = tintColor
        tabBar.unselectedItemTintColor = .secondaryLabel

        if #available(iOS 26.0, *) {
            // Keep the system appearance so iOS can render its native Liquid Glass tab bar.
        } else {
            let appearance = UITabBarAppearance()
            appearance.configureWithTransparentBackground()
            appearance.backgroundEffect = UIBlurEffect(style: .systemChromeMaterial)
            tabBar.standardAppearance = appearance
            tabBar.scrollEdgeAppearance = appearance
        }
    }

    func tabBarController(_ tabBarController: UITabBarController, didSelect viewController: UIViewController) {
        guard !applyingSelection else { return }
        guard
            let index = tabBarController.viewControllers?.firstIndex(of: viewController),
            ids.indices.contains(index)
        else { return }
        onSelectId?(ids[index])
    }
}

private extension UIColor {
    convenience init(hex: String) {
        let value = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        var number: UInt64 = 0
        Scanner(string: value).scanHexInt64(&number)
        self.init(
            red: CGFloat((number >> 16) & 0xff) / 255,
            green: CGFloat((number >> 8) & 0xff) / 255,
            blue: CGFloat(number & 0xff) / 255,
            alpha: 1
        )
    }
}
