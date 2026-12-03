import com.sun.source.tree.*;
import com.sun.source.util.*;
import javax.tools.*;
import java.nio.file.*;
import java.util.*;

// AST del compilador JDK: analiza fuentes sin compilar dependencias ni ejecutar la aplicación.
class ConcurrencyInventory {
    static String quote(String value) { return "\""+value.replace("\\","\\\\").replace("\"","\\\"")+"\""; }
    public static void main(String[] args) throws Exception {
        Path root=Path.of(args[0]);
        var files=Files.walk(root).filter(p->p.toString().endsWith(".java")).map(Path::toFile).toList();
        var compiler=ToolProvider.getSystemJavaCompiler();
        try(var manager=compiler.getStandardFileManager(null,null,null)) {
            var task=(JavacTask)compiler.getTask(null,manager,null,List.of("-proc:none"),null,manager.getJavaFileObjectsFromFiles(files));
            var trees=Trees.instance(task); var output=new ArrayList<String>();
            for(var unit:task.parse()) {
                var positions=trees.getSourcePositions();
                new TreePathScanner<Void,String>() {
                    public Void visitClass(ClassTree node,String parent) { return super.visitClass(node,node.getSimpleName().toString()); }
                    public Void visitMethod(MethodTree node,String owner) {
                        var mechanisms=new TreeSet<String>();
                        new TreeScanner<Void,Void>() {
                            public Void visitLambdaExpression(LambdaExpressionTree lambda,Void v) { return null; }
                            public Void visitMethodInvocation(MethodInvocationTree call,Void v) {
                                String s=call.getMethodSelect().toString();
                                if(s.equals("executor.submit")) mechanisms.add("envio_pool_hilos");
                                if(s.startsWith("executor.set")) mechanisms.add("pool_hilos_configuracion");
                                if(s.matches(".*\\.(tryLock|unlock|tryAcquire|release|readLock|writeLock)")) mechanisms.add("exclusion_mutua");
                                if(s.matches(".*\\.(incrementAndGet|decrementAndGet|accumulateAndGet)")) mechanisms.add("atomicos");
                                if(s.equals("future.get") || s.equals("f.cancel")) mechanisms.add("coordinacion_futuros");
                                if(s.endsWith("wasApplied")) mechanisms.add("cas_cassandra_lwt");
                                if(s.endsWith("withInt") && call.getArguments().toString().contains("NETTY_IO_SIZE")) mechanisms.add("hilos_driver_configuracion");
                                return super.visitMethodInvocation(call,v);
                            }
                        }.scan(node.getBody(),null);
                        if(!mechanisms.isEmpty() || Arrays.asList(args).contains("--all")) {
                            long start=unit.getLineMap().getLineNumber(positions.getStartPosition(unit,node));
                            long end=unit.getLineMap().getLineNumber(positions.getEndPosition(unit,node)-1);
                            String file="apps/events/src/main/java/"+root.relativize(Path.of(unit.getSourceFile().toUri())).toString().replace('\\','/');
                            output.add("{\"backend\":\"Spring Boot\",\"file\":"+quote(file)+",\"function\":"+quote(owner+"."+node.getName())+",\"start\":"+start+",\"end\":"+end+",\"mechanisms\":["+String.join(",",mechanisms.stream().map(ConcurrencyInventory::quote).toList())+"]}");
                        }
                        return null;
                    }
                }.scan(unit,"");
            }
            System.out.println("["+String.join(",",output)+"]");
        }
    }
}
