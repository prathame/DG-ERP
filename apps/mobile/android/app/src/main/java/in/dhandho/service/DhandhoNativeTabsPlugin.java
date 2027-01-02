package in.dhandho.service;

import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;

import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.material.bottomnavigation.BottomNavigationView;
import com.google.android.material.navigation.NavigationBarView;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.HashMap;
import java.util.Map;

@CapacitorPlugin(name = "DhandhoNativeTabs")
public final class DhandhoNativeTabsPlugin extends Plugin {
    private BottomNavigationView tabBar;
    private final Map<Integer, String> itemIds = new HashMap<>();
    private int nextItemId = 4100;
    private boolean requestedVisible;
    private boolean applyingSelection;
    private boolean darkMode;
    private int tintColor = Color.rgb(242, 125, 38);

    @PluginMethod
    public void setItems(PluginCall call) {
        JSArray items = call.getArray("items");
        String selectedId = call.getString("selectedId", "");
        if (items == null) {
            call.reject("Tab items are required");
            return;
        }

        getActivity().runOnUiThread(() -> {
            BottomNavigationView view = ensureTabBar();
            if (view == null) {
                call.reject("Native tab bar is unavailable");
                return;
            }

            view.setOnItemSelectedListener(null);
            view.getMenu().clear();
            itemIds.clear();
            for (int index = 0; index < Math.min(items.length(), 5); index++) {
                try {
                    JSONObject item = items.getJSONObject(index);
                    if (item == null) continue;
                    String id = item.getString("id");
                    String label = item.getString("label");
                    String icon = item.getString("icon");
                    int menuId = nextItemId++;
                    view.getMenu().add(0, menuId, index, label).setIcon(iconDrawable(icon));
                    itemIds.put(menuId, id);
                } catch (JSONException exception) {
                    call.reject("A tab item is invalid", exception);
                    return;
                }
            }

            int selectedMenuId = menuIdFor(selectedId);
            if (selectedMenuId != View.NO_ID) {
                applyingSelection = true;
                view.setSelectedItemId(selectedMenuId);
                applyingSelection = false;
            }
            applyAppearance();
            view.setOnItemSelectedListener(item -> {
                String id = itemIds.get(item.getItemId());
                if (id == null) return false;
                if (!applyingSelection) {
                    JSObject event = new JSObject();
                    event.put("id", id);
                    notifyListeners("tabSelected", event);
                }
                return true;
            });
            updateVisibility();
            call.resolve();
        });
    }

    @PluginMethod
    public void setSelectedTab(PluginCall call) {
        String id = call.getString("id", "");
        getActivity().runOnUiThread(() -> {
            if (tabBar != null) {
                int menuId = menuIdFor(id);
                if (menuId != View.NO_ID && tabBar.getSelectedItemId() != menuId) {
                    applyingSelection = true;
                    tabBar.setSelectedItemId(menuId);
                    applyingSelection = false;
                }
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void setAppearance(PluginCall call) {
        darkMode = call.getBoolean("darkMode", false);
        tintColor = parseColor(call.getString("tintColor", "#F27D26"));
        getActivity().runOnUiThread(() -> {
            applyAppearance();
            call.resolve();
        });
    }

    @PluginMethod
    public void setVisible(PluginCall call) {
        requestedVisible = call.getBoolean("visible", false);
        getActivity().runOnUiThread(() -> {
            updateVisibility();
            call.resolve();
        });
    }

    @Nullable
    private BottomNavigationView ensureTabBar() {
        if (tabBar != null) return tabBar;
        FrameLayout root = getActivity().findViewById(android.R.id.content);
        if (root == null) return null;

        BottomNavigationView view = new BottomNavigationView(getActivity());
        view.setLabelVisibilityMode(NavigationBarView.LABEL_VISIBILITY_LABELED);
        view.setItemHorizontalTranslationEnabled(false);
        view.setItemActiveIndicatorEnabled(true);
        view.setElevation(dp(8));
        view.setVisibility(View.GONE);

        FrameLayout.LayoutParams layout = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(64),
                Gravity.BOTTOM
        );
        root.addView(view, layout);
        ViewCompat.setOnApplyWindowInsetsListener(view, (target, insets) -> {
            int bottom = insets.getInsets(WindowInsetsCompat.Type.navigationBars()).bottom;
            target.setPadding(target.getPaddingLeft(), 0, target.getPaddingRight(), bottom);
            // Bound the content height; Material's wrap-content minimum made the bar oversized.
            target.setMinimumHeight(0);
            ViewGroup.LayoutParams params = target.getLayoutParams();
            params.height = dp(64) + bottom;
            target.setLayoutParams(params);
            boolean keyboardOpen = insets.isVisible(WindowInsetsCompat.Type.ime());
            target.setVisibility(requestedVisible && !keyboardOpen ? View.VISIBLE : View.GONE);
            return insets;
        });
        ViewCompat.requestApplyInsets(view);

        tabBar = view;
        applyAppearance();
        return view;
    }

    private void applyAppearance() {
        if (tabBar == null) return;
        int idle = darkMode ? Color.rgb(173, 178, 184) : Color.rgb(92, 96, 101);
        int surface = darkMode ? Color.rgb(20, 22, 24) : Color.WHITE;
        int[][] states = new int[][] { new int[] { android.R.attr.state_checked }, new int[] {} };
        int[] colors = new int[] { tintColor, idle };
        ColorStateList stateColors = new ColorStateList(states, colors);
        tabBar.setItemIconTintList(stateColors);
        tabBar.setItemTextColor(stateColors);
        tabBar.setBackgroundTintList(ColorStateList.valueOf(surface));
        tabBar.setItemActiveIndicatorColor(ColorStateList.valueOf(withAlpha(tintColor, 36)));
    }

    private void updateVisibility() {
        if (tabBar == null) return;
        WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(tabBar);
        boolean keyboardOpen = insets != null && insets.isVisible(WindowInsetsCompat.Type.ime());
        tabBar.setVisibility(requestedVisible && !itemIds.isEmpty() && !keyboardOpen ? View.VISIBLE : View.GONE);
    }

    private int menuIdFor(String id) {
        for (Map.Entry<Integer, String> entry : itemIds.entrySet()) {
            if (entry.getValue().equals(id)) return entry.getKey();
        }
        return View.NO_ID;
    }

    private Drawable iconDrawable(String icon) {
        int resource;
        switch (icon) {
            case "house": resource = R.drawable.native_tab_home; break;
            case "chart.bar.xaxis": resource = R.drawable.native_tab_analytics; break;
            case "person.2": resource = R.drawable.native_tab_masters; break;
            case "doc.text": resource = R.drawable.native_tab_invoices; break;
            case "doc.plaintext": resource = R.drawable.native_tab_quotations; break;
            case "shippingbox": resource = R.drawable.native_tab_distribution; break;
            case "indianrupeesign.circle": resource = R.drawable.native_tab_finance; break;
            case "cube.box": resource = R.drawable.native_tab_inventory; break;
            case "gearshape": resource = R.drawable.native_tab_settings; break;
            default: resource = R.drawable.native_tab_more; break;
        }
        return ContextCompat.getDrawable(getActivity(), resource);
    }

    private int dp(int value) {
        return Math.round(value * getActivity().getResources().getDisplayMetrics().density);
    }

    private static int parseColor(String value) {
        try {
            return Color.parseColor(value);
        } catch (IllegalArgumentException ignored) {
            return Color.rgb(242, 125, 38);
        }
    }

    private static int withAlpha(int color, int alpha) {
        return Color.argb(alpha, Color.red(color), Color.green(color), Color.blue(color));
    }
}
