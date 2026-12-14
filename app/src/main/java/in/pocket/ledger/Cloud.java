package in.pocket.ledger;

import android.accounts.AccountManager;
import android.app.Activity;
import android.content.*;
import android.webkit.*;
import androidx.work.*;
import com.google.android.gms.auth.api.identity.*;
import com.google.android.gms.common.AccountPicker;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

public final class Cloud {
    private final Activity activity;
    private final WebView view;
    private final SharedPreferences prefs;
    private static final int PICK=201, AUTH=202, FILE=203;
    private String account;
    private boolean restore;
    private final ExecutorService io=Executors.newSingleThreadExecutor();
    Cloud(Activity a,WebView w){activity=a;view=w;prefs=DriveJob.prefs(a);}
    private void js(String code){view.post(()->view.evaluateJavascript(code,null));}
    private void message(String text){js("window.cloudMessage && cloudMessage("+JSONObject.quote(text)+")");}
    @JavascriptInterface public void status(){
        String email=prefs.getString("email","");
        long last=prefs.getLong("last",0);
        message(email.isEmpty()?"Daily backup is off.":email+" · "+(last==0?"No completed backup":"Last backup "+new Date(last))+" "+prefs.getString("notice",""));
    }
    @JavascriptInterface public void snapshot(String data){
        if(!prefs.contains("email"))return;
        prefs.edit().putString("snapshot",data).apply();
    }
    @JavascriptInterface public void stop(){
        prefs.edit().clear().commit();
        WorkManager.getInstance(activity).cancelUniqueWork(DriveJob.WORK);
        status();
    }
    @JavascriptInterface public void pickFile(){
        activity.runOnUiThread(()->activity.startActivityForResult(
            new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),FILE));
    }
    @JavascriptInterface public void begin(boolean restoring){
        activity.runOnUiThread(()->{
            restore=restoring;
            try{
                AccountPicker.AccountChooserOptions opts=new AccountPicker.AccountChooserOptions.Builder()
                    .setAllowableAccountsTypes(Collections.singletonList("com.google"))
                    .setAlwaysShowAccountPicker(true).build();
                activity.startActivityForResult(AccountPicker.newChooseAccountIntent(opts),PICK);
            }catch(Exception e){message("Google account picker unavailable.");}
        });
    }
    private void receive(String raw){
        try{
            JSONObject data=new JSONObject(raw);
            long stamp=data.optLong("lastScan",0);
            js("window.receiveBackup && receiveBackup("+JSONObject.quote(data.toString())+","+stamp+")");
        }catch(Exception e){message("Invalid Pocket JSON.");}
    }
    void result(int code,int result,Intent data){
        if(result!=Activity.RESULT_OK||data==null){message("Cancelled.");return;}
        if(code==FILE){
            io.execute(()->{
                try{receive(DriveJob.read(activity.getContentResolver().openInputStream(data.getData())));}
                catch(Exception e){message("Could not read the selected file.");}
            });
            return;
        }
        try{
            AuthorizationClient client=Identity.getAuthorizationClient(activity);
            if(code==PICK){
                account=data.getStringExtra(AccountManager.KEY_ACCOUNT_NAME);
                client.authorize(DriveJob.request(account)).addOnSuccessListener(this::authorized)
                    .addOnFailureListener(e->message("Drive authorization failed. Check Google OAuth configuration."));
            }else if(code==AUTH&&account!=null)authorized(client.getAuthorizationResultFromIntent(data));
            else message("Choose your Google account again.");
        }catch(Exception e){message("Could not authorize Drive.");}
    }
    private void authorized(AuthorizationResult result){
        if(result.hasResolution()){
            try{
                activity.startIntentSenderForResult(result.getPendingIntent().getIntentSender(),AUTH,null,0,0,0);
            }catch(Exception e){message("Unable to request Drive access.");}
            return;
        }
        String token=result.getAccessToken(),email=account;
        if(token==null||email==null){message("Choose your Google account again.");return;}
        if(restore){
            message("Looking for the latest Drive backup…");
            io.execute(()->{
                try{
                    String raw=DriveJob.restore(token);
                    if(raw==null)message("No Pocket backup found in this account.");
                    else receive(raw);
                }catch(Exception e){message("Drive restore failed. Local data is unchanged.");}
            });
            return;
        }
        new android.app.AlertDialog.Builder(activity).setTitle("Enable daily backups?")
            .setMessage("Upload this ledger to "+email+" now and daily. Each backup creates a new copy. Previous backups remain in Drive.")
            .setNegativeButton("Cancel",null).setPositiveButton("Enable",(d,i)->{
                prefs.edit().clear().putString("email",email).apply();
                view.evaluateJavascript("localStorage.pocket",value->{
                    try{
                        String data=new JSONArray("["+value+"]").getString(0);
                        new JSONObject(data).getJSONObject("profile");
                        snapshot(data);
                        Constraints network=new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
                        PeriodicWorkRequest work=new PeriodicWorkRequest.Builder(DriveJob.class,1,TimeUnit.DAYS)
                            .setInitialDelay(1,TimeUnit.DAYS).setConstraints(network).build();
                        WorkManager.getInstance(activity).enqueueUniquePeriodicWork(DriveJob.WORK,ExistingPeriodicWorkPolicy.UPDATE,work);
                        message("Saving first backup…");
                        io.execute(()->{
                            try{DriveJob.upload(prefs,email,token);status();}
                            catch(Exception e){message("First upload failed. Daily backup is scheduled. Reconnect to retry now.");}
                        });
                    }catch(Exception e){stop();message("Save a profile first.");}
                });
            }).show();
    }
}
