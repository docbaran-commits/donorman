import Capacitor
import UIKit

class DonorManBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(StorePurchasesPlugin())
    }
}
