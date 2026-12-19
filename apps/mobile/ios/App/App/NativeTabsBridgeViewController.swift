import Capacitor

final class NativeTabsBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(DhandhoNativeTabsPlugin())
    }
}
