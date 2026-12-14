package in.pocket.ledger;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import android.database.Cursor;
import android.provider.Telephony.Sms;
import org.json.*;

public class Main extends Activity {
    private Cloud cloud;
    private WebView view;
    private final String permission = android.Manifest.permission.READ_SMS;
    public void onCreate(Bundle state) {
        super.onCreate(state);
        view = new WebView(this);
        view.setOnApplyWindowInsetsListener((v,i)->{
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),
                i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());
            return i.consumeSystemWindowInsets();
        });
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
        setContentView(view);
        view.loadUrl("file:///android_asset/index.html");
    }
    protected void onActivityResult(int code,int result,android.content.Intent data){
        super.onActivityResult(code,result,data);
        cloud.result(code,result,data);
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
        @JavascriptInterface public void enable(){
            runOnUiThread(()->requestPermissions(new String[]{permission},1));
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
                    if(body.matches("(?is).*(rs|inr|₹).*"))
                        rows.put(new JSONArray().put(c.getString(0)).put(c.getLong(1)).put(body).put(c.getString(3)));
                }
                return rows.toString();
            }catch(RuntimeException ex){return "error";}
        }
    }
}
