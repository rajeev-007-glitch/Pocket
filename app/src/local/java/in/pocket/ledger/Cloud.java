package in.pocket.ledger;

import android.app.Activity;
import android.content.Intent;
import android.webkit.*;
import java.io.*;
import org.json.*;
import static java.nio.charset.StandardCharsets.UTF_8;

/** File-only bridge for standalone builds without Google Play services. */
public final class Cloud {
    private final Activity activity;
    private final WebView view;
    private static final int IMPORT=301,EXPORT=302;
    Cloud(Activity activity,WebView view){this.activity=activity;this.view=view;}
    private void js(String code){view.post(()->view.evaluateJavascript(code,null));}
    private void message(String text){js("window.cloudMessage && cloudMessage("+JSONObject.quote(text)+")");}
    @JavascriptInterface public void status(){message("Local build · Google Drive unavailable. JSON files contain private financial data and are unencrypted.");}
    @JavascriptInterface public void stop(){}
    @JavascriptInterface public void snapshot(String ignored){}
    @JavascriptInterface public void pickFile(){pick(IMPORT);}
    @JavascriptInterface public void exportFile(){pick(EXPORT);}
    private void pick(int request){
        activity.runOnUiThread(()->{
            Intent i=new Intent(request==IMPORT?Intent.ACTION_OPEN_DOCUMENT:Intent.ACTION_CREATE_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE).setType(request==IMPORT?"*/*":"application/json");
            if(request==EXPORT)i.putExtra(Intent.EXTRA_TITLE,"Pocket.json");
            try{activity.startActivityForResult(i,request);}
            catch(Exception e){message("File picker unavailable.");}
        });
    }
    void result(int request,int result,Intent intent){
        if(result!=Activity.RESULT_OK||intent==null||intent.getData()==null)return;
        if(request==EXPORT){
            view.evaluateJavascript("localStorage.pocket",raw->new Thread(()->{
                try(OutputStream out=activity.getContentResolver().openOutputStream(intent.getData(),"wt")){
                    String data=new JSONArray("["+raw+"]").getString(0);
                    new JSONObject(data).getJSONObject("profile");
                    out.write(data.getBytes(UTF_8));
                }catch(Exception e){message("Export failed.");return;}
                message("Pocket JSON exported.");
            }).start());
        }else if(request==IMPORT){
            new Thread(()->{
                try(InputStream in=activity.getContentResolver().openInputStream(intent.getData());
                    ByteArrayOutputStream bytes=new ByteArrayOutputStream()){
                    byte[] buf=new byte[8192];
                    int n;
                    while((n=in.read(buf))!=-1){
                        if(bytes.size()+n>8*1024*1024)throw new IOException();
                        bytes.write(buf,0,n);
                    }
                    JSONObject data=new JSONObject(bytes.toString("UTF-8"));
                    js("window.receiveBackup && receiveBackup("+JSONObject.quote(data.toString())+","+data.optLong("lastScan",0)+")");
                }catch(Exception e){message("Could not import Pocket JSON.");}
            }).start();
        }
    }
}
