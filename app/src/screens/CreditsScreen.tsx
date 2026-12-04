import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { PlainText as Text } from '../components/ui/Text';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { OPEN_SOURCE_NOTICES } from '../generated/credits';
import { colors } from '../theme/theme';
export function CreditsScreen({navigation}:NativeStackScreenProps<RootStackParamList,'Credits'>){
 const insets=useSafeAreaInsets();const[open,setOpen]=useState<number|null>(null);const[note,setNote]=useState('');
 return <ScrollView style={{backgroundColor:colors.bg}} contentContainerStyle={{padding:24,paddingTop:insets.top+16,paddingBottom:insets.bottom+32,gap:18}}>
  <ScreenHeader title="Licenses and credits" onBack={()=>navigation.goBack()}/>
  <Text>ClariBuddy uses the following open-source libraries and bundled resources. Their authors retain their rights. Package notices are reproduced below.</Text>
  {OPEN_SOURCE_NOTICES.map((item,index)=><View key={`${item.name}-${index}`} style={{padding:16,gap:10,backgroundColor:colors.card}}>
   <Pressable accessibilityRole="button" accessibilityState={{expanded:open===index}} onPress={()=>setOpen(open===index?null:index)}><Text>{item.name}{'\n'}{item.version} — {item.license}</Text></Pressable>
   {open===index&&<>
    <Text selectable>{item.text}</Text>
    {!!item.source&&<Pressable onPress={()=>void Linking.openURL(item.source.replace(/^git\+/,'').replace(/^git:/,'https:').replace(/\.git$/,'')).catch(()=>setNote('Could not open the source link.'))}><Text>Source and license details ↗</Text></Pressable>}
   </>}
  </View>)}
  <Text>Bookshelf, collection and dock source credit: componentry.dev (MIT). </Text>
  {!!note&&<Text>{note}</Text>}
 </ScrollView>;
}
