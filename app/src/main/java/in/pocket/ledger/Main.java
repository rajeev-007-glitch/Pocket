package in.pocket.ledger;

import android.app.Activity;
import android.os.Bundle;
import android.content.res.Configuration;
import android.os.Build;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.widget.FrameLayout;
import android.graphics.Insets;
import android.graphics.Color;
import android.webkit.*;
import android.database.Cursor;
import android.provider.Telephony.Sms;
import org.json.*;

public class Main extends Activity {
    private Cloud cloud;
    private WebView view;
    private FrameLayout safeArea;
    private final String permission = android.Manifest.permission.READ_SMS;
    public void onCreate(Bundle state) {
        super.onCreate(state);
        view = new WebView(this);
        // WebView draws fixed elements relative to its viewport. Resize the
        // viewport itself so both hit testing and painting stay inside the bars.
        safeArea = new FrameLayout(this);
        safeArea.setBackgroundColor(Color.rgb(243,246,244));
        safeArea.addView(view,FrameLayout.LayoutParams.MATCH_PARENT,FrameLayout.LayoutParams.MATCH_PARENT);
        if(Build.VERSION.SDK_INT >= 30){
            getWindow().setDecorFitsSystemWindows(false);
            safeArea.setOnApplyWindowInsetsListener((container,insets)->{
                Insets bars=insets.getInsetsIgnoringVisibility(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                Insets keyboard=insets.getInsets(WindowInsets.Type.ime());
                container.setPadding(bars.left,bars.top,bars.right,Math.max(bars.bottom,keyboard.bottom));
                return WindowInsets.CONSUMED;
            });
        }
        view.getSettings().setJavaScriptEnabled(true);
        view.getSettings().setDomStorageEnabled(true);
        view.getSettings().setAllowFileAccess(false);
        view.getSettings().setAllowContentAccess(false);
        view.setWebChromeClient(new WebChromeClient());
        view.setWebViewClient(new WebViewClient(){
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r){return true;}
        });
        view.addJavascriptInterface(new Inbox(),"Inbox");
        cloud=new Cloud(this,view);
        view.addJavascriptInterface(cloud,"Cloud");
        setContentView(safeArea);
        safeArea.requestApplyInsets();
        if(Build.VERSION.SDK_INT>=33){
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::routeBack);
        }
        view.loadUrl("file:///android_asset/index.html");
    }
    private boolean backPending;
    private void routeBack(){
        if(backPending)return;
        backPending=true;
        view.evaluateJavascript("typeof pocketBack==='function' && pocketBack()",handled->{
            backPending=false;
            if("false".equals(handled))moveTaskToBack(true);
        });
    }
    @Override public void onBackPressed(){routeBack();}
    @Override public void onConfigurationChanged(Configuration config){
        super.onConfigurationChanged(config);
        view.evaluateJavascript("window.applyTheme && applyTheme()",null);
    }
    protected void onActivityResult(int code,int result,android.content.Intent data){
        super.onActivityResult(code,result,data);
        cloud.result(code,result,data);
    }
    // Vote for a supported rate without forcing a display resolution change.
    private void preferSmoothMotion(){
        android.view.Display display = view.getDisplay();
        if(display == null)return;
        float rate = 0;
        for(float hz : display.getSupportedRefreshRates()){
            if(hz > 60.5f && hz <= 120.5f)rate = Math.max(rate,hz);
        }
        android.view.WindowManager.LayoutParams params = getWindow().getAttributes();
        if(params.preferredRefreshRate != rate){
            params.preferredRefreshRate = rate;
            getWindow().setAttributes(params);
        }
    }
    @Override public void onWindowFocusChanged(boolean focused){
        super.onWindowFocusChanged(focused);
        if(focused && view != null)preferSmoothMotion();
    }
    public void onResume(){
        super.onResume();
        view.evaluateJavascript("window.syncInbox && syncInbox()",null);
    }
    public void onRequestPermissionsResult(int code,String[] names,int[] results){
        super.onRequestPermissionsResult(code,names,results);
        view.evaluateJavascript("syncInbox()",null);
    }
    public class Inbox {
        @JavascriptInterface public boolean nightMode(){
            return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;
        }
        @JavascriptInterface public void darkBars(boolean dark){
            runOnUiThread(()->{
                int color=dark?Color.rgb(12,16,24):Color.rgb(243,246,244);
                safeArea.setBackgroundColor(color);
                if(Build.VERSION.SDK_INT >= 30){
                    WindowInsetsController controller=getWindow().getInsetsController();
                    int light=WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS |
                              WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                    if(controller!=null)controller.setSystemBarsAppearance(dark?0:light,light);
                }
            });
        }
        @JavascriptInterface public void enable(){
            runOnUiThread(()->requestPermissions(new String[]{permission},1));
        }
        @JavascriptInterface public boolean permitted(){
            return checkSelfPermission(permission)==0;
        }
        @JavascriptInterface public String recent(){
            if(checkSelfPermission(permission)!=0) return "disabled";
            JSONArray rows=new JSONArray();
            try(Cursor c=getContentResolver().query(Sms.Inbox.CONTENT_URI,
                new String[]{"_id","date","body","address"},"date >= ?",
                new String[]{String.valueOf(System.currentTimeMillis()-30L*86400000)},"date ASC")){
                if(c==null)return "error";
                while(c.moveToNext()){
                    String body=c.getString(2);
                    if(body==null || body.matches("(?is).*\\b(otp|verification code|one.time password)\\b.*")) continue;
                    if(body.matches("(?is).*(?:rs\\.?|inr|₹)\\s*[0-9].*"))
                        rows.put(new JSONArray().put(c.getString(0)).put(c.getLong(1)).put(body).put(c.getString(3)));
                }
                return new JSONArray().put(c.getCount()).put(rows).toString();
            }catch(SecurityException denied){return "restricted";
            }catch(RuntimeException ex){return "error";}
        }
    }
}
