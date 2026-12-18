package in.dhandho.service;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(DhandhoNativeTabsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
