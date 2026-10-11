import React, {PropsWithChildren} from 'react';
import {ActivityIndicator, Image, ImageSourcePropType, Pressable, ScrollView, StyleProp, StyleSheet, Text, TextProps, TextStyle, View, ViewStyle} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ChevronLeft, ChevronRight, Mic} from 'lucide-react-native';

export const C={ink:'#191F28',body:'#333D4B',muted:'#6B7684',subtle:'#A2AAB5',brand:'#3366FF',brandDark:'#1F4FE0',bluepale:'#EDF2FF',bg:'#F2F4F7',white:'#FFFFFF',line:'#E9ECF0',red:'#E5404B',redpale:'#FFEFEF',green:'#0B8A5E',greenpale:'#E4F6EE',amber:'#B86E00',amberpale:'#FFF3DC',navy:'#141B2D'};

// Fluent Emoji 3D (MIT, Microsoft) — bundled so the app works without a network.
const emojiSources={
  siren:require('../assets/emoji/siren.png'),camera:require('../assets/emoji/camera.png'),bell:require('../assets/emoji/bell.png'),mic:require('../assets/emoji/mic.png'),
  gear:require('../assets/emoji/gear.png'),antenna:require('../assets/emoji/antenna.png'),search:require('../assets/emoji/search.png'),check:require('../assets/emoji/check.png'),
  warning:require('../assets/emoji/warning.png'),hourglass:require('../assets/emoji/hourglass.png'),people:require('../assets/emoji/people.png'),memo:require('../assets/emoji/memo.png'),
  speaker:require('../assets/emoji/speaker.png'),computer:require('../assets/emoji/computer.png'),pin:require('../assets/emoji/pin.png'),party:require('../assets/emoji/party.png'),
  eyes:require('../assets/emoji/eyes.png'),robot:require('../assets/emoji/robot.png'),bulb:require('../assets/emoji/bulb.png'),wave:require('../assets/emoji/wave.png'),
  shield:require('../assets/emoji/shield.png'),chart:require('../assets/emoji/chart.png'),clipboard:require('../assets/emoji/clipboard.png'),vibration:require('../assets/emoji/vibration.png'),
  plug:require('../assets/emoji/plug.png'),film:require('../assets/emoji/film.png'),sparkles:require('../assets/emoji/sparkles.png'),plus:require('../assets/emoji/plus.png'),
  calendar:require('../assets/emoji/calendar.png'),speech:require('../assets/emoji/speech.png'),folder:require('../assets/emoji/folder.png'),pause:require('../assets/emoji/pause.png'),
  play:require('../assets/emoji/play.png'),stop:require('../assets/emoji/stop.png'),house:require('../assets/emoji/house.png'),x:require('../assets/emoji/x.png'),
} satisfies Record<string,ImageSourcePropType>;
export type EmojiName=keyof typeof emojiSources;
export function Emoji({name,size=28,style}:{name:EmojiName;size?:number;style?:StyleProp<any>}) {return <Image source={emojiSources[name]} accessibilityElementsHidden importantForAccessibility="no" resizeMode="contain" style={[{width:size,height:size},style]}/>}
// Soft tinted tile behind a 3D emoji, as used for category icons.
export function EmojiTile({name,size=52,tint=C.bg,radius}:{name:EmojiName;size?:number;tint?:string;radius?:number}) {return <View style={{width:size,height:size,borderRadius:radius??size*.32,backgroundColor:tint,alignItems:'center',justifyContent:'center'}}><Emoji name={name} size={size*.66}/></View>}

export function T({children,style,bold=false,...rest}:TextProps & {bold?:boolean}) {return <Text {...rest} style={[{fontFamily:bold?'NotoSansKR_700Bold':'NotoSansKR_400Regular',fontSize:14,lineHeight:22,color:C.ink,includeFontPadding:false},style]}>{children}</Text>}
export function Button({title,onPress,secondary=false,danger=false,ghost=false,loading=false,disabled=false,icon,testID,compact=false}: {title:string;onPress:()=>void;secondary?:boolean;danger?:boolean;ghost?:boolean;loading?:boolean;disabled?:boolean;icon?:React.ReactNode;testID?:string;compact?:boolean}) {
  const bg=ghost?C.white:secondary?C.bluepale:danger?C.red:C.brand;const fg=ghost?C.body:secondary?C.brand:C.white;
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={title} accessibilityState={{disabled:disabled||loading,busy:loading}} disabled={disabled||loading} onPress={onPress} style={({pressed})=>[S.button,compact&&{minHeight:46,borderRadius:12},ghost&&{borderWidth:1,borderColor:C.line},{backgroundColor:bg,opacity:disabled?.4:1,transform:[{scale:pressed?.98:1}]},pressed&&{opacity:.85}]}>{loading?<ActivityIndicator color={fg}/>:icon}<T bold style={{color:fg,fontSize:compact?15:16,lineHeight:24}}>{title}</T></Pressable>;
}
export function Header({title,onBack,onVoice,right,large}: {title:string;onBack?:()=>void;onVoice?:()=>void;right?:React.ReactNode;large?:boolean}) {
  const big=large??!onBack;
  return <View style={S.header}>{onBack&&<Pressable accessibilityRole="button" accessibilityLabel="뒤로가기" onPress={onBack} hitSlop={8} style={S.back}><ChevronLeft color={C.ink} size={26}/></Pressable>}<T bold numberOfLines={1} style={{fontSize:big?24:18,lineHeight:big?34:28,flex:1,letterSpacing:-.4}}>{title}</T>{right}{onVoice&&<Pressable accessibilityRole="button" accessibilityLabel="음성 도우미 열기" testID="voice-open" onPress={onVoice} style={({pressed})=>[S.mic,pressed&&{opacity:.7}]}><Mic size={20} color={C.brand}/></Pressable>}</View>;
}
export function Page({children,style}:PropsWithChildren<{style?:StyleProp<ViewStyle>}>) {return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[{paddingHorizontal:20,paddingTop:6,paddingBottom:32,flexGrow:1},style]}>{children}</ScrollView>}
export function Title({children,style}:PropsWithChildren<{style?:StyleProp<TextStyle>}>) {return <T bold style={[{fontSize:24,lineHeight:34,letterSpacing:-.6,marginBottom:6},style]}>{children}</T>}
export function Muted({children,style,...rest}:TextProps) {return <T {...rest} style={[{color:C.muted},style]}>{children}</T>}
export function Line({space=24}:{space?:number}) {return <View style={{height:1,backgroundColor:C.line,marginVertical:space}}/>}
const tones={blue:[C.bluepale,C.brand],red:[C.redpale,C.red],green:[C.greenpale,C.green],amber:[C.amberpale,C.amber],gray:['#E4E7EC',C.body]} as const;
export type Tone=keyof typeof tones;
export function Badge({text,tone='blue',dot=false}:{text:string;tone?:Tone;dot?:boolean}) {return <View style={{backgroundColor:tones[tone][0],paddingHorizontal:9,paddingVertical:3,borderRadius:999,alignSelf:'flex-start',flexDirection:'row',alignItems:'center',gap:5}}>{dot&&<View style={{width:6,height:6,borderRadius:3,backgroundColor:tones[tone][1]}}/>}<T bold style={{color:tones[tone][1],fontSize:11,lineHeight:18}}>{text}</T></View>}
export function Card({children,style,onPress,testID,accessibilityLabel,flat=false}:PropsWithChildren<{style?:StyleProp<ViewStyle>;onPress?:()=>void;testID?:string;accessibilityLabel?:string;flat?:boolean}>) {
  const base=flat?S.flatCard:S.card;
  if(!onPress)return <View testID={testID} style={[base,style]}>{children}</View>;
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({pressed})=>[base,style,pressed&&{transform:[{scale:.985}],opacity:.92}]}>{children}</Pressable>;
}
export function SectionHeader({title,action,onAction,count,actionLabel}:{title:string;action?:string;onAction?:()=>void;count?:number;actionLabel?:string}) {
  return <View style={{flexDirection:'row',alignItems:'center',marginTop:28,marginBottom:12,gap:6}}><T bold style={{fontSize:18,lineHeight:27,letterSpacing:-.3}}>{title}</T>{count!==undefined&&<T bold style={{fontSize:18,lineHeight:27,color:C.brand}}>{count}</T>}<View style={{flex:1}}/>{action&&onAction&&<Pressable accessibilityRole="button" accessibilityLabel={actionLabel||action} onPress={onAction} hitSlop={8} style={{flexDirection:'row',alignItems:'center',minHeight:44}}><T style={{color:C.muted,fontSize:13}}>{action}</T><ChevronRight size={16} color={C.muted}/></Pressable>}</View>;
}
export function Row({title,subtitle,onPress,icon,emoji,right,last=false,testID}: {title:string;subtitle?:string;onPress?:()=>void;icon?:React.ReactNode;emoji?:EmojiName;right?:React.ReactNode;last?:boolean;testID?:string}) {
  return <Pressable testID={testID} accessibilityRole={onPress?'button':undefined} accessibilityLabel={title} onPress={onPress} disabled={!onPress} style={({pressed})=>[{paddingVertical:16,paddingHorizontal:18,flexDirection:'row',alignItems:'center',gap:14,backgroundColor:pressed?C.bg:'transparent'},!last&&{borderBottomWidth:1,borderBottomColor:C.line}]}>{emoji?<EmojiTile name={emoji} size={42}/>:icon}<View style={{flex:1}}><T bold style={{fontSize:15,lineHeight:23}}>{title}</T>{subtitle&&<Muted numberOfLines={2} style={{fontSize:12,lineHeight:19,marginTop:2}}>{subtitle}</Muted>}</View>{right??(onPress?<ChevronRight size={20} color={C.subtle}/>:null)}</Pressable>;
}
export function Notice({children,error=false,emoji}:PropsWithChildren<{error?:boolean;emoji?:EmojiName}>) {return <View style={{backgroundColor:error?C.redpale:C.bluepale,padding:14,borderRadius:14,marginVertical:10,flexDirection:'row',gap:10,alignItems:'flex-start'}}><Emoji name={emoji??(error?'warning':'bulb')} size={22} style={{marginTop:1}}/><T style={{color:error?C.red:C.body,fontSize:13,lineHeight:21,flex:1}}>{children}</T></View>}
export function Chip({label,selected,onPress,count,testID,disabled=false,radio=false,style}:{label:string;selected:boolean;onPress:()=>void;count?:number;testID?:string;disabled?:boolean;radio?:boolean;style?:StyleProp<ViewStyle>}) {
  return <Pressable testID={testID} accessibilityRole={radio?'radio':'button'} accessibilityState={radio?{checked:selected,disabled}:{selected,disabled}} disabled={disabled} onPress={onPress} style={[S.chip,{backgroundColor:selected?C.ink:C.white,borderColor:selected?C.ink:C.line,opacity:disabled?.45:1},style]}><T bold style={{color:selected?C.white:C.body,fontSize:13}}>{label}</T>{count!==undefined&&<T bold style={{color:selected?'#9DB4FF':C.subtle,fontSize:13}}>{count}</T>}</Pressable>;
}
export function EmptyState({emoji,title,description,action}:{emoji:EmojiName;title:string;description?:string;action?:React.ReactNode}) {return <View style={S.empty}><Emoji name={emoji} size={84}/><View><T bold style={{fontSize:19,textAlign:'center',lineHeight:29}}>{title}</T>{description&&<Muted style={{textAlign:'center',marginTop:6,fontSize:13,lineHeight:21}}>{description}</Muted>}</View>{action}</View>}
// Fixed bottom call-to-action area so the primary action stays within thumb reach.
export function BottomBar({children,safe=false}:PropsWithChildren<{safe?:boolean}>) {const insets=useSafeAreaInsets();return <View style={[S.bottomBar,{paddingBottom:safe?Math.max(insets.bottom,14):14}]}>{children}</View>}

export const shadow={boxShadow:'0px 2px 12px rgba(25,31,40,0.06)'} as ViewStyle;
export const S=StyleSheet.create({
  header:{height:60,paddingHorizontal:20,flexDirection:'row',alignItems:'center',gap:8,backgroundColor:C.bg},
  back:{width:40,height:44,justifyContent:'center',marginLeft:-8},
  mic:{width:42,height:42,borderRadius:21,backgroundColor:C.white,alignItems:'center',justifyContent:'center',boxShadow:'0px 1px 6px rgba(25,31,40,0.08)'},
  button:{minHeight:54,paddingHorizontal:18,paddingVertical:12,borderRadius:14,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:8},
  input:{borderWidth:1,borderColor:C.line,borderRadius:12,paddingHorizontal:15,paddingVertical:13,minHeight:52,color:C.ink,fontSize:15,fontFamily:'NotoSansKR_400Regular',backgroundColor:C.white},
  label:{fontSize:14,marginTop:22,marginBottom:8},
  section:{fontSize:13,lineHeight:20,color:C.muted,marginTop:26,marginBottom:10,marginLeft:4},
  link:{color:C.brand,fontSize:13,lineHeight:21},
  chip:{paddingHorizontal:15,minHeight:40,borderRadius:999,borderWidth:1,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5},
  card:{backgroundColor:C.white,borderRadius:20,boxShadow:'0px 2px 12px rgba(25,31,40,0.06)'},
  flatCard:{backgroundColor:C.white,borderRadius:20},
  empty:{flex:1,alignItems:'center',justifyContent:'center',paddingVertical:56,gap:18},
  bottomBar:{paddingHorizontal:20,paddingTop:12,backgroundColor:C.white,borderTopWidth:1,borderTopColor:C.line,flexDirection:'row',gap:10},
});
