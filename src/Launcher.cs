using System;
using System.IO;
using System.Diagnostics;
using System.Threading;
using System.Reflection;
using System.Windows.Forms;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using Obj=System.Collections.Generic.Dictionary<string,object>;

internal sealed class Launcher {
    readonly PipeSession pipe;
    readonly Dictionary<string,string> sessions=new Dictionary<string,string>();
    readonly Dictionary<string,long> nextChecks=new Dictionary<string,long>();
    readonly HashSet<string> hooks=new HashSet<string>();
    readonly Stopwatch uptime=Stopwatch.StartNew();
    readonly string script;
    static Stream Resource(string name){return Assembly.GetExecutingAssembly().GetManifestResourceStream(name);}
    static string Read(string name){using(var sr=new StreamReader(Resource(name)))return sr.ReadToEnd();}
    static string Appearance(){
        using(var buf=new MemoryStream()){
            using(var s=Resource("photo"))s.CopyTo(buf);
            return Read("js").Trim()+"("+new JavaScriptSerializer().Serialize(Read("css"))+",'data:image/png;base64,"+Convert.ToBase64String(buf.ToArray())+"')";
        }
    }
    public Launcher(PipeSession p){pipe=p;script=Appearance();}
#if TEST
    public static readonly string Url=new Uri(Path.GetFullPath(@"tests\preview.html")).AbsoluteUri;
    static bool Allowed(string url){return url==Url;}
    static readonly string Guard="location.href==="+new JavaScriptSerializer().Serialize(Url);
    public string testSession;
    public int testContext;
#else
    static bool Allowed(string url){
        return url.StartsWith("app://-/",StringComparison.Ordinal) && !url.StartsWith("app://-/browser") && !url.StartsWith("app://-/application-network");
    }
    const string Guard="location.protocol==='app:'&&location.host==='-'&&!/^\\/(browser|application-network)/.test(location.pathname)";
#endif
    public string Eval(string session,int ctx,string expr){
        var results=pipe.Call("Runtime.evaluate",new {expression=expr,contextId=ctx,returnByValue=true},session);
        if(results.ContainsKey("exceptionDetails"))throw new InvalidOperationException("evaluate");
        var value=(Obj)results["result"];
        return value.ContainsKey("value")?Convert.ToString(value["value"]):"";
    }
    public bool Apply(){
        var open=new HashSet<string>();
        bool ok=false;
        foreach(Obj page in (object[])pipe.Call("Target.getTargets")["targetInfos"]){
            if((string)page["type"]!="page"||!Allowed((string)page["url"]))continue;
            string id=(string)page["targetId"], session;
            open.Add(id);
            long next;
            if(nextChecks.TryGetValue(id,out next) && uptime.ElapsedMilliseconds<next){ok=true;continue;}
            if(!sessions.TryGetValue(id,out session))
            {
                sessions[id]=session=(string)pipe.Call("Target.attachToTarget",new {targetId=id,flatten=true})["sessionId"];
                // Keep regular reloads independent of the window discovery interval.
                var boot="if(window===top && ("+Guard+")){const mount=()=>{if(document.body&&document.head&&!globalThis.__codexStyleV1){"+script+";}};"+
                    "if(document.body)mount();else{const watch=new MutationObserver(()=>{if(document.body&&document.head){watch.disconnect();mount()}});watch.observe(document,{childList:true,subtree:true})}}";
                try{
                    pipe.Call("Page.enable",null,session);
                    pipe.Call("Page.addScriptToEvaluateOnNewDocument",new {source=boot,worldName="CodexStyle.Appearance.v1"},session);
                    hooks.Add(id);
                }
                catch(InvalidOperationException){} // Existing isolated-world path remains available.
            }
            Obj frame;
            try {frame=(Obj)((Obj)pipe.Call("Page.getFrameTree",null,session)["frameTree"])["frame"];}
            catch(InvalidOperationException){sessions.Remove(id);hooks.Remove(id);nextChecks.Remove(id);continue;}
            if(!Allowed((string)frame["url"]))continue;
            var ctx=(int)pipe.Call("Page.createIsolatedWorld",new {frameId=frame["id"],worldName="CodexStyle.Appearance.v1"},session)["executionContextId"];
#if TEST
            testSession=session;testContext=ctx;
#endif
            string state=Eval(session,ctx,"("+Guard+")&&document.body&&document.head?(globalThis.__codexStyleV1?.state()||'load'):'wait'");
            if(state=="load")state=Eval(session,ctx,"("+Guard+")?"+script+":'wait'");
            if(state!="wait" && state!="idle"){
                ok=true;
                // The in-page observer handles thread changes. Re-check only as a fallback.
                if(hooks.Contains(id))nextChecks[id]=uptime.ElapsedMilliseconds+30000;
            }
        }
        foreach(var id in new List<string>(sessions.Keys))if(!open.Contains(id)){
            sessions.Remove(id);hooks.Remove(id);nextChecks.Remove(id);
        }
        return ok;
    }
    // A native instance owns the single-instance lock. Only the user may quit it.
    internal static bool WaitForExitOrCancel(Func<bool> running,Func<bool> retry,Action pause){
        if(!running())return true;
        do {
            if(!retry())return false;
            for(int i=0;i<15;i++){
                if(!running())return true;
                pause();
            }
        }while(running());
        return true;
    }
#if !TEST
    static bool Running(){
        foreach(var p in Process.GetProcessesByName("ChatGPT")){
            using(p)try {
                if(p.SessionId==Process.GetCurrentProcess().SessionId && p.MainModule.FileName.IndexOf(@"\OpenAI.Codex_",StringComparison.OrdinalIgnoreCase)>=0)return true;
            }catch(System.ComponentModel.Win32Exception){}catch(InvalidOperationException){}
        }
        return false;
    }
    const string Title="Codex 美化";
    static void Info(string text){MessageBox.Show(text,Title,MessageBoxButtons.OK,MessageBoxIcon.Information);}
    static void Reopen(){
        // Use the registered Windows app to restore the running instance, including tray mode.
        Process.Start(new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),"explorer.exe"),
            @"shell:AppsFolder\OpenAI.Codex_2p2nqsd0c76g0!App"){ UseShellExecute=false });
    }
    [STAThread] static void Main(){
        bool first;
        using(var mutex=new Mutex(true,@"Local\CodexStyle.App.v1",out first)){
            try{
                if(!first){
                    for(int i=0;i<16&&!Running();i++)Thread.Sleep(100);
                    if(Running())Reopen();
                    return;
                }
                if(!WaitForExitOrCancel(Running,()=>MessageBox.Show(
                    "原版 ChatGPT 还在运行，当前窗口无法直接加载美化。\n\n"+
                    "请先保存工作，等任务完成后，右键任务栏右下角的 ChatGPT 托盘图标，选择「退出」，再点「重试」。\n\n"+
                    "点「取消」可继续使用原版。启动器不会关闭你的对话。",
                    Title,MessageBoxButtons.RetryCancel,MessageBoxIcon.Information)==DialogResult.Retry,
                    ()=>Thread.Sleep(100))){
                    if(Running())Reopen();
                    return;
                }
                string exe=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),@"Microsoft\WindowsApps\OpenAI.Codex_2p2nqsd0c76g0\chatgpt-desktop.exe");
                if(!File.Exists(exe)){Info("没有找到应用启动别名 chatgpt-desktop.exe。请检查 Windows 应用执行别名或使用原版入口。");return;}
                using(var p=new PipeSession(exe)){
                    var app=new Launcher(p);
                    bool ready=false, warned=false;
                    var clock=Stopwatch.StartNew();
                    while(!p.Closed){
                        try{ready|=app.Apply();}
                        catch(InvalidOperationException){}
                        catch(TimeoutException){}
                        catch(IOException){break;}
                        if(!ready&&!warned&&clock.Elapsed.TotalSeconds>45){
                            warned=true;Info("尚未连接到聊天界面。请打开一个对话，若背景仍未显示，请使用原版入口。");
                        }
                        for(int tick=0;tick<(ready?20:2)&&!p.Closed;tick++)Thread.Sleep(100);
                    }
                    if(!ready&&!warned && clock.Elapsed.TotalSeconds<20)Info("应用未建立样式连接。请检查是否已完全退出旧窗口，或暂时从原版入口启动。");
                }
            }catch(Exception e){Info("未能启动美化，原版入口仍然可用。\n"+e.Message);}
        }
    }
#endif
}
