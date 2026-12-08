import React from 'react';
import {useRouter} from 'expo-router';
import {useSession} from '../session';
import {ResetScreen} from '../RecoveryScreen';
export default function ResetRoute(){const {client,user}=useSession();const router=useRouter();return <ResetScreen client={client} onBack={()=>router.replace(user?'/':'/login')}/>;}
