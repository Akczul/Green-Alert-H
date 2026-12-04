import {useEffect,useState} from 'react';
import {getPasswordPolicy,getResetPasswordPolicy} from '../services/api';

// La UI nunca deduce el mínimo a partir de un correo o un rol que envíe el cliente.
export function usePasswordPolicy({resetToken,enabled=true}={}) {
  const [policy,setPolicy]=useState({minLength:15,loading:enabled});
  useEffect(()=>{
    if(!enabled)return;
    const controller=new AbortController();
    const request=resetToken
      ? getResetPasswordPolicy(resetToken,{signal:controller.signal})
      : getPasswordPolicy({signal:controller.signal});
    Promise.resolve(request).then(response=>{
      if(controller.signal.aborted)return;
      const data=response.data?.data;
      setPolicy({minLength:data?.minLength===8&&data?.mfaGuaranteed===true?8:15,loading:false});
    }).catch(()=>{if(!controller.signal.aborted)setPolicy({minLength:15,loading:false});});
    return()=>controller.abort();
  },[resetToken,enabled]);
  return policy;
}
