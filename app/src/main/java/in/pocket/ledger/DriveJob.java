package in.pocket.ledger;

import android.accounts.Account;
import android.content.*;
import androidx.work.*;
import com.google.android.gms.auth.api.identity.*;
import com.google.android.gms.common.api.Scope;
import com.google.android.gms.tasks.Tasks;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.TimeUnit;
import org.json.*;
import static java.nio.charset.StandardCharsets.UTF_8;

public class DriveJob extends Worker {
    static final String WORK="pocket-daily";
    static final String ROOT="https://www.googleapis.com/";
    static final String FILE="pocket-v1.json";
    static SharedPreferences prefs(Context c){return c.getSharedPreferences(WORK,0);}
    static AuthorizationRequest request(String email){
        return AuthorizationRequest.builder()
            .setAccount(new Account(email,"com.google"))
            .setRequestedScopes(Collections.singletonList(new Scope("https://www.googleapis.com/auth/drive.appdata")))
            .build();
    }
    public DriveJob(Context c, WorkerParameters params){super(c,params);}
    public Result doWork(){
        Context c=getApplicationContext();
        SharedPreferences p=prefs(c);
        String email=p.getString("email","");
        if(email.isEmpty())return Result.success();
        try{
            AuthorizationResult auth=Tasks.await(Identity.getAuthorizationClient(c).authorize(request(email)),60,TimeUnit.SECONDS);
            if(auth.hasResolution()||auth.getAccessToken()==null){
                p.edit().putString("notice","Reconnect Google Drive in settings.").apply();
                return Result.success();
            }
            if(!isStopped())upload(p,email,auth.getAccessToken());
            return Result.success();
        }catch(Exception e){
            p.edit().putString("notice","Daily backup failed. Check connectivity or reconnect.").apply();
            return getRunAttemptCount()<3?Result.retry():Result.success();
        }
    }
    static String read(InputStream stream)throws IOException{
        if(stream==null)throw new IOException();
        try(InputStream in=stream;ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buf=new byte[8192];
            int n;
            while((n=in.read(buf))!=-1){
                if(out.size()+n>8*1024*1024)throw new IOException("Backup too large");
                out.write(buf,0,n);
            }
            return out.toString("UTF-8");
        }
    }
    private static String call(String token,String path,String body,String mime)throws Exception{
        HttpURLConnection con=(HttpURLConnection)new URL(ROOT+path).openConnection();
        try{
            con.setConnectTimeout(15000);
            con.setReadTimeout(30000);
            con.setInstanceFollowRedirects(false);
            con.setRequestProperty("Authorization","Bearer "+token);
            if(body!=null){
                con.setRequestMethod("POST");
                con.setRequestProperty("Content-Type",mime);
                con.setDoOutput(true);
                try(OutputStream out=con.getOutputStream()){out.write(body.getBytes(UTF_8));}
            }
            if(con.getResponseCode()/100!=2)throw new IOException("Drive error");
            return read(con.getInputStream());
        }finally{con.disconnect();}
    }
    static JSONObject files(String token)throws Exception{
        String filter=URLEncoder.encode("name = '"+FILE+"' and trashed = false","UTF-8");
        return new JSONObject(call(token,"drive/v3/files?spaces=appDataFolder&q="+filter+
            "&orderBy=createdTime%20desc&pageSize=1&fields=files(id,createdTime)",null,null))
            .getJSONArray("files").optJSONObject(0);
    }
    static String restore(String token)throws Exception{
        JSONObject f=files(token);
        if(f==null)return null;
        return call(token,"drive/v3/files/"+f.getString("id")+"?alt=media",null,null);
    }
    static synchronized void upload(SharedPreferences p,String email,String token)throws Exception{
        if(!email.equals(p.getString("email","")))return;
        String data=p.getString("snapshot","");
        if(data.isEmpty())throw new IOException();
        String boundary="pocket"+UUID.randomUUID();
        String meta=new JSONObject().put("name",FILE).put("parents",new JSONArray().put("appDataFolder")).toString();
        String payload="--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+meta+
          "\r\n--"+boundary+"\r\nContent-Type: application/json\r\n\r\n"+data+"\r\n--"+boundary+"--\r\n";
        if(!email.equals(p.getString("email","")))return;
        call(token,"upload/drive/v3/files?uploadType=multipart",payload,"multipart/related; boundary="+boundary);
        if(email.equals(p.getString("email","")))
            p.edit().putLong("last",System.currentTimeMillis()).remove("notice").apply();
    }
}
