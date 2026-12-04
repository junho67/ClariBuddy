import React, { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { Text } from '../components/ui/Text';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { request } from '../online/client';
import { BUNDLED_LEGAL } from '../generated/legal';
import { colors, radius, space } from '../theme/theme';

const body={color:colors.textMid,fontSize:15,lineHeight:22} as const;
const linkStyle={color:colors.accent,fontSize:15,fontWeight:'700' as const};
const chip=(on:boolean)=>({paddingHorizontal:space(3),minHeight:36,justifyContent:'center' as const,borderRadius:radius.pill,backgroundColor:on?colors.accent:colors.card});
const chipText=(on:boolean)=>({color:on?colors.onAccent:colors.textHi,fontSize:14,fontWeight:'700' as const});
interface Notice{title:string;version:string;operator:string;contact:string;sections:readonly {heading:string;paragraphs:readonly string[]}[];links:readonly {label:string;url:string}[]}
export function PrivacyScreen({navigation}:NativeStackScreenProps<RootStackParamList,'Privacy'>){
  const insets=useSafeAreaInsets();const[language,setLanguage]=useState<'en'|'ko'>('en');const[kind,setKind]=useState<'privacy'|'terms'>('privacy');
  const[document,setDocument]=useState<Notice>(BUNDLED_LEGAL.en.privacy);const[error,setError]=useState('');
  useEffect(()=>{let active=true;setDocument(BUNDLED_LEGAL[language][kind]);void request<Notice>(`/api/legal/${kind}${language==='ko'?'/ko':''}`,{token:null}).then(d=>{if(active&&d?.sections?.length)setDocument(d);}).catch(()=>{});return()=>{active=false;};},[language,kind]);
  const open=async(url:string)=>{try{await Linking.openURL(url);}catch{setError('Could not open the link. Try again when connected.');}};
  return <ScrollView style={{backgroundColor:colors.bg}} contentContainerStyle={{padding:24,paddingTop:insets.top+16,paddingBottom:insets.bottom+32,gap:20}}>
    <ScreenHeader title={language==='ko'?'개인정보와 이용약관':'Privacy and terms'} onBack={()=>navigation.goBack()}/>
    <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}>
      <Pressable accessibilityRole="button" accessibilityState={{selected:language==='en'}} onPress={()=>setLanguage('en')} style={chip(language==='en')}><Text style={chipText(language==='en')}>English</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityState={{selected:language==='ko'}} onPress={()=>setLanguage('ko')} style={chip(language==='ko')}><Text style={chipText(language==='ko')}>한국어</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={()=>setKind(kind==='privacy'?'terms':'privacy')} style={chip(false)}><Text style={chipText(false)}>{kind==='privacy'?(language==='ko'?'이용약관 보기':'Show terms'):(language==='ko'?'개인정보처리방침 보기':'Show privacy policy')}</Text></Pressable>
    </View>
    <Text style={{fontSize:22,fontWeight:'800',color:colors.textHi}}>{document.title}</Text>
    <Text selectable style={{...body,fontSize:13}}>{document.operator} — {document.contact}{'\n'}{document.version}</Text>
    {document.sections.map(section=><View key={section.heading} style={{gap:12}}>
      <Text style={{fontSize:19,fontWeight:'800',color:colors.textHi}}>{section.heading}</Text>
      {section.paragraphs.map((paragraph,index)=><Text key={index} selectable style={body}>{paragraph}</Text>)}
    </View>)}
    {document.links.map(link=><Pressable key={link.url} accessibilityRole="link" onPress={()=>void open(link.url)}><Text style={linkStyle}>{link.label} ↗</Text></Pressable>)}
    <Pressable onPress={()=>navigation.navigate('Support')}><Text style={linkStyle}>{language==='ko'?'앱 안에서 문의하고 답변 읽기':'Send a private support request and read replies'}</Text></Pressable>
    <Pressable onPress={()=>navigation.navigate('Credits')}><Text style={linkStyle}>{language==='ko'?'오픈소스 라이선스와 자산 출처':'Open-source licenses and asset credits'}</Text></Pressable>
    {!!error&&<Text accessibilityLiveRegion="polite" style={{...body,color:colors.danger}}>{error}</Text>}
  </ScrollView>;
}
