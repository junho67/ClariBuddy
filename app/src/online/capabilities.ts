import {useEffect,useState} from 'react';
import {request,serverConfigured} from './client';
export interface Capabilities{readerEnabled:boolean;accountsEnabled:boolean;roomEnabled:boolean;loaded:boolean}
let current:Capabilities={readerEnabled:false,accountsEnabled:serverConfigured,roomEnabled:serverConfigured,loaded:false};
const listeners=new Set<(value:Capabilities)=>void>();let pending:Promise<void>|null=null;
export function refreshCapabilities(){
 if(!pending)pending=request<Omit<Capabilities,'loaded'>>('/api/config',{token:null,timeout:5000}).then(value=>{current={...value,loaded:true};listeners.forEach(fn=>fn(current));}).catch(()=>{current={...current,loaded:true,readerEnabled:false};listeners.forEach(fn=>fn(current));}).finally(()=>{pending=null;});
 return pending;
}
export function useCapabilities(){const[value,setValue]=useState(current);useEffect(()=>{listeners.add(setValue);void refreshCapabilities();return()=>{listeners.delete(setValue);};},[]);return value;}
