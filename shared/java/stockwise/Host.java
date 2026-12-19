package stockwise;
import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.webkit.*;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.ImageView;
import android.widget.TextView;
import android.graphics.Color;
import android.graphics.Typeface;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import org.json.JSONObject;

public class Host extends Activity {
 private SQLiteDatabase db;
 private WebView view;
 private final ExecutorService files=Executors.newSingleThreadExecutor();
 private static final String ROOT="https://appassets.androidplatform.net/";
 private String pending;
 @Override public void onCreate(Bundle saved){
  super.onCreate(saved);
  db=openOrCreateDatabase("inventory.db",MODE_PRIVATE,null);
  if(db.getVersion()==0){db.beginTransaction();try{
   db.execSQL("CREATE TABLE journal(seq INTEGER PRIMARY KEY, uid TEXT UNIQUE NOT NULL, payload TEXT NOT NULL CHECK(length(payload)>0))");
   db.execSQL("CREATE TABLE meta(id INTEGER PRIMARY KEY CHECK(id=1), rev INTEGER NOT NULL CHECK(rev>=0))");
   db.execSQL("INSERT INTO meta VALUES(1,0)");db.setVersion(1);db.setTransactionSuccessful();
  }finally{db.endTransaction();}}
  if(db.getVersion()!=1)throw new IllegalStateException("Unsupported database");
  view=new WebView(this);
  showSplash();
  view.setOnApplyWindowInsetsListener((v,i)->{v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());return i.consumeSystemWindowInsets();});
  WebSettings config=view.getSettings();config.setAllowContentAccess(false);config.setAllowFileAccess(false);config.setBlockNetworkLoads(true);config.setJavaScriptEnabled(true);
  view.setWebViewClient(new WebViewClient(){
   @Override public void onPageFinished(WebView v,String url){setContentView(view);}
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){return true;}
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
    String u=req.getUrl().toString();if(u.startsWith(ROOT))try{
     String file=u.substring(ROOT.length());if(file.matches("[a-zA-Z0-9_-]+\\.(html|mjs|woff2|css|png|svg)")){
      String mime=file.endsWith("html")?"text/html":file.endsWith("css")?"text/css":file.endsWith("mjs")?"text/javascript":file.endsWith("svg")?"image/svg+xml":file.endsWith("png")?"image/png":"font/woff2";
      return new WebResourceResponse(mime,"UTF-8",getAssets().open(file));
     }
    }catch(IOException ignored){}return new WebResourceResponse("text/plain","UTF-8",null);
   }
  });view.addJavascriptInterface(new Bridge(),"Native");view.loadUrl(ROOT+"index.html");
 }
 private void showSplash(){
  int bgId=getResources().getIdentifier("launcher_background","color",getPackageName());
  int iconId=getResources().getIdentifier("launcher_foreground","drawable",getPackageName());
  int bg=bgId==0?Color.rgb(18,61,53):getResources().getColor(bgId);
  LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);
  root.setGravity(Gravity.CENTER);root.setBackgroundColor(bg);
  ImageView logo=new ImageView(this);
  if(iconId!=0)logo.setImageResource(iconId);
  LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(144,144);
  root.addView(logo,lp);
  TextView wordmark=new TextView(this);wordmark.setText("STOCKWISE");
  wordmark.setTextColor(Color.WHITE);wordmark.setTextSize(24);
  wordmark.setTypeface(Typeface.create("sans-serif",Typeface.BOLD));
  wordmark.setLetterSpacing(0.12f);wordmark.setGravity(Gravity.CENTER);
  LinearLayout.LayoutParams tp=new LinearLayout.LayoutParams(-2,-2);
  tp.topMargin=18;root.addView(wordmark,tp);
  setContentView(root);
 }
 private long revision(){try(Cursor c=db.rawQuery("SELECT rev FROM meta",null)){c.moveToFirst();return c.getLong(0);}}
 public class Bridge {
  @JavascriptInterface public synchronized String read(){StringBuilder s=new StringBuilder("{\"rev\":"+revision()+",\"events\":[");try(Cursor c=db.rawQuery("SELECT payload FROM journal ORDER BY seq",null)){while(c.moveToNext()){if(!c.isFirst())s.append(',');s.append(c.getString(0));}}return s.append("]}").toString();}
  @JavascriptInterface public synchronized boolean write(long expected,String json,boolean append){
   db.beginTransaction();try{if(expected!=revision())return false;
    org.json.JSONArray batch=new org.json.JSONArray(json);
    if(!append)db.delete("journal",null,null);
    for(int i=0;i<batch.length();i++){JSONObject e=batch.getJSONObject(i);String payload=e.toString();if(payload.length()>200000)return false;db.execSQL("INSERT INTO journal(uid,payload) VALUES(?,?)",new Object[]{e.getString("id"),payload});}
    db.execSQL("UPDATE meta SET rev=rev+1");db.setTransactionSuccessful();return true;
   }catch(Exception ex){return false;}finally{db.endTransaction();}
  }
  @JavascriptInterface public void save(String name,String contents){runOnUiThread(()->{pending=contents;startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(name.endsWith("csv")?"text/csv":"application/json").putExtra(Intent.EXTRA_TITLE,name),1);});}
  @JavascriptInterface public void open(){runOnUiThread(()->startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE),2));}
 }
 private void send(String js){runOnUiThread(()->{if(!isDestroyed())view.evaluateJavascript(js,null);});}
 @Override protected void onActivityResult(int code,int result,Intent data){super.onActivityResult(code,result,data);String out=pending;pending=null;if(result!=RESULT_OK||data==null)return;
  files.execute(()->{try{if(code==1){if(out==null)throw new IOException();try(OutputStream f=getContentResolver().openOutputStream(data.getData(),"wt")){f.write(out.getBytes(StandardCharsets.UTF_8));}send("notice('Export saved')");}
   else if(code==2){try(InputStream f=getContentResolver().openInputStream(data.getData());ByteArrayOutputStream b=new ByteArrayOutputStream()){byte[] buf=new byte[8192];int n;while((n=f.read(buf))!=-1){if(b.size()+n>33554432)throw new IOException();b.write(buf,0,n);}send("restoreFile("+JSONObject.quote(b.toString("UTF-8"))+")");}}
  }catch(Exception e){send("notice('File operation failed. Check access and size.')");}});
 }
 @Override public void onBackPressed(){view.evaluateJavascript("window.backAction && window.backAction()",s->{if(!"true".equals(s))finish();});}
 @Override protected void onDestroy(){view.destroy();files.shutdown();db.close();super.onDestroy();}
}
