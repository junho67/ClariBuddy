import React, { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { PlainText as Text, TextInput } from '../components/ui/Text';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { ensureSession, loadSession, POLICY_VERSION, request } from '../online/client';
import { colors, radius, space } from '../theme/theme';

const linkStyle={color:colors.accent,fontWeight:'700' as const};
const muted={color:colors.textMid,fontSize:14,lineHeight:20};
type Ticket={id:string;category:string;message:string;response:string|null;status:string;created_at:number};
const CATEGORIES=[['bug','App problem'],['privacy','Data and privacy'],['safety','Safety or abuse'],['account','Account help']] as const;
export function SupportScreen({navigation,route}:NativeStackScreenProps<RootStackParamList,'Support'>){
  const ai=route.params?.topic==='ai';
  const insets=useSafeAreaInsets();const[category,setCategory]=useState(ai?'safety':'bug');const[message,setMessage]=useState('');
  const[accepted,setAccepted]=useState(false);const[busy,setBusy]=useState(false);const[note,setNote]=useState('');const[tickets,setTickets]=useState<Ticket[]>([]);
  const refresh=async()=>{if(!(await loadSession()))return;const result=await request<{tickets:Ticket[]}>('/api/support');setTickets(result.tickets);};
  useEffect(()=>{void refresh().catch(()=>{});},[]);
  const act=async(fn:()=>Promise<void>)=>{setBusy(true);setNote('');try{await fn();}catch(e){setNote(e instanceof Error?e.message:'Please try again.');}finally{setBusy(false);}};
  const send=()=>act(async()=>{
    const session=await ensureSession();
    await request('/api/support',{method:'POST',token:session.token,body:{category,message:ai?`AI score reading report: ${message}`:message,privacyVersion:POLICY_VERSION}});
    setMessage('');setAccepted(false);await refresh();setNote('Request received. Return here to read replies; no email is sent.');
  });
  const contact=process.env.EXPO_PUBLIC_SUPPORT_EMAIL??'rchoi2029@gmail.com';
  return <ScrollView style={{backgroundColor:colors.bg}} keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:24,paddingTop:insets.top+16,paddingBottom:insets.bottom+32,gap:18}}>
    <ScreenHeader title="Help and support" onBack={()=>navigation.goBack()}/>
    {ai&&<Text>Report an incorrect or unsafe AI score reading. Describe the issue below. The score image and AI output are not attached automatically.</Text>}
    <Text style={muted}>Send a private request and read the reply here. Your message and account or guest identity are stored on our server in Australia for up to 30 days after the latest update. Do not include passwords, recovery keys or unnecessary sensitive information.</Text>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>{CATEGORIES.map(([id,label])=><Pressable key={id} accessibilityRole="radio" accessibilityState={{selected:category===id}} onPress={()=>setCategory(id)} style={{paddingHorizontal:space(3),minHeight:38,justifyContent:'center',borderRadius:radius.pill,backgroundColor:category===id?colors.accent:colors.card}}><Text style={{fontSize:14,fontWeight:'700',color:category===id?colors.onAccent:colors.textHi}}>{label}</Text></Pressable>)}</View>
    <TextInput accessibilityLabel="Support message" placeholder="Describe what happened (10–1900 characters)" multiline maxLength={1900} value={message} onChangeText={setMessage} placeholderTextColor={colors.textLow} style={{minHeight:150,padding:16,borderWidth:1,borderColor:colors.line,borderRadius:radius.lg,color:colors.textHi,fontSize:15,textAlignVertical:'top'}}/>
    <Text style={{...muted,fontSize:12,textAlign:'right',marginTop:-10}}>{message.trim().length} / 1900</Text>
    <Pressable accessibilityRole="checkbox" accessibilityState={{checked:accepted}} onPress={()=>setAccepted(v=>!v)} style={{flexDirection:'row',gap:12,alignItems:'flex-start'}}>
      <View style={{width:24,height:24,borderRadius:6,borderWidth:2,borderColor:accepted?colors.accent:colors.textLow,backgroundColor:accepted?colors.accent:'transparent',alignItems:'center',justifyContent:'center',marginTop:1}}>{accepted&&<Text style={{color:colors.onAccent,fontSize:15,lineHeight:18,fontWeight:'800'}}>✓</Text>}</View>
      <Text style={{flex:1,fontSize:14,lineHeight:20}}>I agree to send this message and identity to support as described in the privacy policy.</Text>
    </Pressable>
    {!busy&&(message.length>0||accepted)&&(message.trim().length<10||!accepted)&&<Text style={{...muted,color:colors.accent}} accessibilityLiveRegion="polite">{message.trim().length<10?`Write at least 10 characters to send (${10-message.trim().length} more).`:'Tick the box above to send.'}</Text>}
    <PrimaryButton label="Send private request" disabled={busy||!accepted||message.trim().length<10} loading={busy} onPress={()=>void send()}/>
    <Pressable onPress={()=>navigation.navigate('Privacy')}><Text style={linkStyle}>Privacy policy, terms and overseas processing</Text></Pressable>
    <Pressable disabled={busy} onPress={()=>void act(refresh)}><Text style={linkStyle}>Refresh my requests and replies</Text></Pressable>
    {!!note&&<Text accessibilityLiveRegion="polite">{note}</Text>}
    {tickets.map(ticket=><View key={ticket.id} style={{padding:18,gap:10,backgroundColor:colors.card}}>
      <Text>{new Date(ticket.created_at).toLocaleDateString()} — {ticket.status==='open'?'Waiting for support':'Replied'}</Text>
      <Text selectable>{ticket.message}</Text>
      {!!ticket.response&&<Text selectable>Support: {ticket.response}</Text>}
      <Text selectable>Reference: {ticket.id}</Text>
    </View>)}
    <Text style={muted}>Guest replies are available on this device while its session is active. Save the reference if you need to contact support later.</Text>
    <Text selectable style={muted}>Operator: {process.env.EXPO_PUBLIC_OPERATOR_NAME??'최찬석'}{ '\n' }Contact: {contact}</Text>
    <Pressable onPress={()=>void act(async()=>{await Linking.openURL(`mailto:${contact}`);})}><Text style={linkStyle}>Open email app (optional)</Text></Pressable>
  </ScrollView>;
}
