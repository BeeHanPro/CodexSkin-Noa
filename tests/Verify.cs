using System;
using System.Threading;
using System.IO;
class Verify {
 static Launcher app;
 static PipeSession pipe;
 static string Eval(string js){return app.Eval(app.testSession,app.testContext,js);}
 static void Expect(string value){
    Thread.Sleep(325);
    string actual=Eval("__codexStyleV1.state()");
    Console.WriteLine(actual);
    if(actual!=value)throw new Exception("Expected "+value);
 }
 static void Size(int w,int h){pipe.Call("Emulation.setDeviceMetricsOverride",new {width=w,height=h,deviceScaleFactor=1,mobile=false},app.testSession);}
 static void Check(string expr){
    if(Eval("Boolean("+expr+")")!="True")throw new Exception("Failed "+expr.Substring(0,Math.Min(130,expr.Length)));
 }
 static void SwitchTest(string file){
    string js=File.ReadAllText(file);
    var res=(System.Collections.Generic.Dictionary<string,object>)pipe.Call("Runtime.evaluate",new {expression=js,contextId=app.testContext,awaitPromise=true,returnByValue=true},app.testSession)["result"];
    if(!res.ContainsKey("value"))throw new Exception(Convert.ToString(res["description"]));
    Console.WriteLine(res["value"]);
    if(!res["value"].ToString().StartsWith("PASS"))throw new Exception("Switch test failed");
 }
 static void Shot(string path){
    Thread.Sleep(400);
    Console.WriteLine(Eval(@"(()=>{let m=document.querySelector('main'),b=getComputedStyle(m,'::before');return [m.clientWidth,m.clientHeight,b.backgroundPosition,b.backgroundSize,b.height,b.opacity,b.backgroundImage.length].join(',')})()"));
    var data=(string)pipe.Call("Page.captureScreenshot",new {format="png"},app.testSession)["data"];
    File.WriteAllBytes("tests/"+path+".png",Convert.FromBase64String(data));
 }
 static int Main(){
    try{
      int asks=0, polls=0;
      if(!Launcher.WaitForExitOrCancel(()=>false,()=>{asks++;return false;},()=>{})||asks!=0)throw new Exception("Clean launch blocked");
      if(Launcher.WaitForExitOrCancel(()=>true,()=>false,()=>{}) )throw new Exception("Cancel should skip launch");
      if(!Launcher.WaitForExitOrCancel(()=>polls<17,()=>++asks<=2,()=>polls++)||asks!=2||polls!=17)throw new Exception("Retry should wait for native exit");
      Console.WriteLine("PASS launcher clean start / cancel / retry after exit");
      var profile=Path.Combine(Path.GetTempPath(),"cx-verify-"+Guid.NewGuid().ToString("N"));
      string browser=Environment.GetEnvironmentVariable("CX_TEST_BROWSER")??Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),@"Microsoft\Edge\Application\msedge.exe");
      using(pipe=new PipeSession(browser,"--headless=new --disable-gpu --disable-background-networking --no-default-browser-check --no-first-run --user-data-dir=\""+profile+"\" \""+Launcher.Url+"\"")){
       try{
        app=new Launcher(pipe);
        for(int i=0;i<32&&!app.Apply();i++)Thread.Sleep(250);
        if(app.testSession==null)throw new Exception("No preview page "+Launcher.Url);
        Size(1600,900);Expect("chatdark");app.Apply();Shot("chat");
        SwitchTest("tests/stress.js");
        SwitchTest("tests/switch.js");
        pipe.Call("Emulation.setEmulatedMedia",new {features=new[]{new {name="prefers-reduced-motion",value="reduce"}}},app.testSession);
        Thread.Sleep(175);
        Check("!document.querySelector('[data-cx-lights],[data-cx-motion]') && document.querySelector('[data-cx-paper]')");
        pipe.Call("Emulation.setEmulatedMedia",new {features=new object[0]},app.testSession);
        Size(1920,1020);Shot("desktop");
        Eval("document.getElementById('file').click()");
        Check("getComputedStyle(document.querySelector('.appbar')).backgroundImage.includes('gradient') && getComputedStyle(document.querySelector('[role=menu]')).backgroundImage.includes('gradient')");
        Shot("file");
        Eval("document.getElementById('file').click();document.getElementById('questions').click()");
        Check("getComputedStyle(document.querySelector('[data-composer-request-card]')).backgroundImage.includes('gradient')");
        Shot("question");
        Eval("document.getElementById('questions').click(); document.getElementById('effort').click()");
        Check("getComputedStyle(document.querySelector('[data-effort-only]')).color==='rgb(255, 218, 157)' && getComputedStyle(document.querySelector('.Fill-demo')).backgroundImage.includes('gradient')");
        Shot("effort");
        Eval("document.getElementById('effort').click()");
        Eval("document.getElementById('home').click()");Expect("homedark");Shot("home");
        Eval("document.getElementById('chat').click();document.documentElement.dataset.theme='light'");Size(780,720);Expect("chatlight");Shot("narrow");
        Eval("window.dispatchEvent(new KeyboardEvent('keydown',{altKey:true,shiftKey:true,code:'KeyF'}))");Expect("focus");
        if(Eval("document.querySelectorAll('[data-cx-paper],[data-cx-compose],[data-cx-side],[data-cx-chrome]').length")!="0")throw new Exception("Focus cleanup failed");
        Eval("__codexStyleV1.reset();window.dispatchEvent(new KeyboardEvent('keydown',{altKey:true,shiftKey:true,code:'KeyB'}))");Expect("chatlight");Shot("panel");
        Eval("__codexStyleV1.set({veil:90})");
        pipe.Call("Page.reload",null,app.testSession);Thread.Sleep(900);
        var tree=(System.Collections.Generic.Dictionary<string,object>)pipe.Call("Page.getFrameTree",null,app.testSession)["frameTree"];
        var frame=(System.Collections.Generic.Dictionary<string,object>)tree["frame"];
        app.testContext=(int)pipe.Call("Page.createIsolatedWorld",new {frameId=frame["id"],worldName="CodexStyle.Appearance.v1"},app.testSession)["executionContextId"];
        Console.WriteLine(Eval("[document.readyState, location.href, typeof __codexStyleV1, document.adoptedStyleSheets.length, document.querySelectorAll('[data-cx-paper]').length].join(' ')"));
        Expect("chatdark");app.Apply();
        if(Eval("document.querySelector('main').style.getPropertyValue('--cx-veil')")!="0.9")throw new Exception("Persistence failed");
        Console.WriteLine("PASS");return 0;
       }finally{try{pipe.Call("Browser.close");}catch{}}
      }
    }catch(Exception e){Console.Error.WriteLine(e);return 1;}
 }
}
