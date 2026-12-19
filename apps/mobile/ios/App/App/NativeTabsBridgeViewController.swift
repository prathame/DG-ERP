import Capacitor

final class NativeTabsBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(DhandhoNativeTabsPlugin())
    }
}
