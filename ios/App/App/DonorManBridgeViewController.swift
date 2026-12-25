import Capacitor
import UIKit

class DonorManBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(StorePurchasesPlugin())
        bridge?.registerPluginInstance(DonorVoicePlugin())

        // Same background as the calculator and the launch screen, in light and dark,
        // so nothing flashes white before the page appears.
        let paper = UIColor(named: "Paper")
        webView?.backgroundColor = paper
        webView?.scrollView.backgroundColor = paper
    }
}
