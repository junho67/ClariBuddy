import React, { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { Text } from '../components/ui/Text';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { request } from '../online/client';
import { BUNDLED_LEGAL } from '../generated/legal';
import { colors } from '../theme/theme';
interface Notice{title:string;version:string;operator:string;contact:string;sections:readonly {heading:string;paragraphs:readonly string[]}[];links:readonly {label:string;url:string}[]}
export function PrivacyScreen({navigation}:NativeStackScreenProps<RootStackParamList,'Privacy'>){
  const insets=useSafeAreaInsets();const[language,setLanguage]=useState<'en'|'ko'>('en');const[kind,setKind]=useState<'privacy'|'terms'>('privacy');
  const[document,setDocument]=useState<Notice>(BUNDLED_LEGAL.en.privacy);const[error,setError]=useState('');
  useEffect(()=>{let active=true;setDocument(BUNDLED_LEGAL[language][kind]);void request<Notice>(`/api/legal/${kind}${language==='ko'?'/ko':''}`,{token:null}).then(d=>{if(active&&d?.sections?.length)setDocument(d);}).catch(()=>{});return()=>{active=false;};},[language,kind]);
  const open=async(url:string)=>{try{await Linking.openURL(url);}catch{setError('Could not open the link. Try again when connected.');}};
  return <ScrollView style={{backgroundColor:colors.bg}} contentContainerStyle={{padding:24,paddingTop:insets.top+16,paddingBottom:insets.bottom+32,gap:20}}>
    <ScreenHeader title={language==='ko'?'개인정보와 이용약관':'Privacy and terms'} onBack={()=>navigation.goBack()}/>
    <View style={{flexDirection:'row',gap:20,flexWrap:'wrap'}}>
      <Pressable accessibilityRole="button" onPress={()=>setLanguage('en')}><Text>English</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={()=>setLanguage('ko')}><Text>한국어</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={()=>setKind(kind==='privacy'?'terms':'privacy')}><Text>{kind==='privacy'?(language==='ko'?'이용약관':'Terms'):(language==='ko'?'개인정보처리방침':'Privacy policy')}</Text></Pressable>
    </View>
    <Text style={{fontSize:22,fontWeight:'800'}}>{document.title}</Text>
    <Text selectable>{document.operator} — {document.contact}{'\n'}{document.version}</Text>
    {document.sections.map(section=><View key={section.heading} style={{gap:12}}>
      <Text style={{fontSize:19,fontWeight:'800'}}>{section.heading}</Text>
      {section.paragraphs.map((paragraph,index)=><Text key={index} selectable>{paragraph}</Text>)}
    </View>)}
    {document.links.map(link=><Pressable key={link.url} accessibilityRole="link" onPress={()=>void open(link.url)}><Text>{link.label} ↗</Text></Pressable>)}
    <Pressable onPress={()=>navigation.navigate('Support')}><Text>{language==='ko'?'앱 안에서 문의하고 답변 읽기':'Send a private support request and read replies'}</Text></Pressable>
    <Pressable onPress={()=>navigation.navigate('Credits')}><Text>{language==='ko'?'오픈소스 라이선스와 자산 출처':'Open-source licenses and asset credits'}</Text></Pressable>
    {!!error&&<Text accessibilityLiveRegion="polite">{error}</Text>}
  </ScrollView>;
}
