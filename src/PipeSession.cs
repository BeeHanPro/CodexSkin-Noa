using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.ComponentModel;
using System.IO;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using Obj = System.Collections.Generic.Dictionary<string,object>;

internal sealed class PipeSession : IDisposable {
    [StructLayout(LayoutKind.Sequential)]
    struct Start {
        public int size;
        public IntPtr reserved,desktop,title;
        public int x,y,w,h,xchars,ychars,fill,flags;
        public short show,cb;
        public IntPtr extra,input,output,error,attrs;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct Proc { public IntPtr handle,thread; public int pid,tid; }
    [DllImport("kernel32",SetLastError=true)]
    static extern bool InitializeProcThreadAttributeList(IntPtr list,int count,int flags,ref IntPtr size);
    [DllImport("kernel32",SetLastError=true)]
    static extern bool UpdateProcThreadAttribute(IntPtr list,int flags,IntPtr key,IntPtr value,IntPtr size,IntPtr old,IntPtr needed);
    [DllImport("kernel32")] static extern void DeleteProcThreadAttributeList(IntPtr list);
    [DllImport("kernel32",SetLastError=true,CharSet=CharSet.Unicode)]
    static extern bool CreateProcessW(string path,StringBuilder args,IntPtr pa,IntPtr ta,bool inherit,int flags,IntPtr env,string cwd,ref Start si,out Proc pi);
    [DllImport("kernel32")] static extern bool CloseHandle(IntPtr h);
    readonly AnonymousPipeServerStream send=new AnonymousPipeServerStream(PipeDirection.Out,HandleInheritability.Inheritable);
    readonly AnonymousPipeServerStream recv=new AnonymousPipeServerStream(PipeDirection.In,HandleInheritability.Inheritable);
    readonly BlockingCollection<Obj> replies=new BlockingCollection<Obj>();
    readonly JavaScriptSerializer writer=new JavaScriptSerializer{MaxJsonLength=16777216};
    int seq;
    public bool Closed {get{return replies.IsCompleted;}}
    public PipeSession(string path,string args="") {
        var read=send.ClientSafePipeHandle.DangerousGetHandle();
        var write=recv.ClientSafePipeHandle.DangerousGetHandle();
        var command=new StringBuilder("\""+path+"\" --remote-debugging-pipe --remote-debugging-io-pipes="+read.ToInt64()+","+write.ToInt64()+" "+args);
        var z=IntPtr.Zero;
        IntPtr size=z;
        InitializeProcThreadAttributeList(z,1,0,ref size);
        var list=Marshal.AllocHGlobal(size);
        var handles=Marshal.AllocHGlobal(2*IntPtr.Size);
        bool init=false;
        try {
            Marshal.WriteIntPtr(handles,read); Marshal.WriteIntPtr(handles,IntPtr.Size,write);
            init=InitializeProcThreadAttributeList(list,1,0,ref size);
            if(!init || !UpdateProcThreadAttribute(list,0,new IntPtr(0x20002),handles,new IntPtr(2*IntPtr.Size),z,z))
                throw new Win32Exception();
            var s=new Start{size=Marshal.SizeOf(typeof(Start)),attrs=list};
            Proc p;
            if(!CreateProcessW(path,command,z,z,true,0x80000,z,Environment.SystemDirectory,ref s,out p))
                throw new Win32Exception();
            CloseHandle(p.thread);CloseHandle(p.handle);
        } catch {Dispose();throw;}
        finally {
            if(init) DeleteProcThreadAttributeList(list);
            Marshal.FreeHGlobal(handles);Marshal.FreeHGlobal(list);
        }
        send.DisposeLocalCopyOfClientHandle();recv.DisposeLocalCopyOfClientHandle();
        new Thread(ReadLoop){IsBackground=true}.Start();
    }
    void ReadLoop(){
        var json=new JavaScriptSerializer{MaxJsonLength=33554432};
        var bytes=new byte[65536];
        try {
            using(var msg=new MemoryStream()){
                int n;
                while((n=recv.Read(bytes,0,bytes.Length))>0){
                    int start=0;
                    for(int k=0;k<n;k++){
                        if(bytes[k]!=0)continue;
                        msg.Write(bytes,start,k-start);start=k+1;
                        try{
                            var o=json.DeserializeObject(Encoding.UTF8.GetString(msg.GetBuffer(),0,(int)msg.Length)) as Obj;
                            if(o!=null&&o.ContainsKey("id"))replies.Add(o);
                        }catch(ArgumentException){}catch(InvalidOperationException){}
                        msg.SetLength(0);
                    }
                    msg.Write(bytes,start,n-start);
                    if(msg.Length>33554432) return;
                }
            }
        }catch(IOException){}catch(ObjectDisposedException){}
        finally{replies.CompleteAdding();}
    }
    public Obj Call(string method,object param=null,string session=null) {
        var m=new Obj{{"id",++seq},{"method",method},{"params",param??new{}}};
        if(session!=null)m["sessionId"]=session;
        var payload=Encoding.UTF8.GetBytes(writer.Serialize(m)+"\0");
        send.Write(payload,0,payload.Length);
        Obj reply;
        while(replies.TryTake(out reply,12000)){
            if(Convert.ToInt32(reply["id"])!=seq) continue;
            if(reply.ContainsKey("error"))throw new InvalidOperationException(method);
            return (Obj)reply["result"];
        }
        if(Closed)throw new EndOfStreamException();
        throw new TimeoutException(method);
    }
    public void Dispose(){send.Dispose();recv.Dispose();}
}
