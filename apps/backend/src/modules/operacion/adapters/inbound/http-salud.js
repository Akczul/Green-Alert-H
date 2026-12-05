export const createHealthHttp=consultar=>async(req,res)=>{
 const result=await consultar();
 return res.status(result.status==='ok'?200:503).json(result);
};
