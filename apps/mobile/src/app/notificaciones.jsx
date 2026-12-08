import React from 'react';
import {router} from 'expo-router';
import {useSession} from '../session';
import {Shell} from '../Shell';
import {NotificationsScreen} from '../NotificationsScreen';
export default function AlertsRoute(){const {client}=useSession();return <Shell><NotificationsScreen client={client} onReports={()=>router.navigate('/reportes')} onReport={id=>router.navigate(`/reporte/${id}`)}/></Shell>;}
