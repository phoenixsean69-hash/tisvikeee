import React, { useState } from 'react';
import { View, Pressable } from 'react-native';
import { Label, Action, Card, ScreenHeading, MiniButton, Field } from '../components/UI';

const FAQ = [
  { words: ['drive', 'car', 'drunk', 'drink', 'alcohol'], question: 'I have been drinking. Can I drive?',
    answer: 'No. Avoid driving after drinking. Call a sober person you trust or arrange reputable transport. Do not use a self-estimated blood alcohol level to decide.' },
  { words: ['friend', 'unconscious', 'vomit', 'unresponsive'], question: 'My friend is unresponsive.',
    answer: 'Call emergency medical services immediately. Stay with them, monitor breathing and follow emergency operator instructions. Do not give them more alcohol.' },
  { words: ['driver', 'ride', 'home', 'taxi'], question: 'How can I get home safely?',
    answer: 'Use Get me home to contact a trusted sober driver, or look for transport nearby. Confirm details directly before travelling.' },
  { words: ['lost', 'location', 'where'], question: 'I do not know where I am.',
    answer: 'Use Help now > Share my location. It will request a GPS position and open your phone sharing menu. You must send it to someone.' },
  { words: ['panic', 'danger', 'emergency', 'help'], question: 'I need help right now.',
    answer: 'Open Help now. Call a trusted contact or use the emergency dialer. Automatic messages and calls only operate when you have opted in and the 15-second check expires while Tisvike is open.' },
];

export function answerQuestion(input) {
  const lower = String(input || '').toLowerCase();
  const ranked = FAQ.map(q => ({ q, score: q.words.filter(word => lower.includes(word)).length }))
    .sort((a,b) => b.score - a.score);
  return ranked[0]?.score ? ranked[0].q.answer : 'For urgent danger, call emergency services. For transport, open Get me home. You can also ask about drinking, rides, friends or location.';
}

export default function Feature({ type, c, goBack, onHelp }) {
  const [chosen, setChosen] = useState(0);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  return <View>
    <View style={{ alignSelf: 'flex-start', marginBottom: 17 }}><MiniButton c={c} label="< Back" onPress={goBack} /></View>
    <ScreenHeading c={c} eyebrow="PRACTICAL GUIDANCE" title={type === 'assistant' ? 'Safety questions' : 'Smart Facts'}
      subtitle={type === 'assistant' ? 'Offline answers to common questions.' : 'Practical advice for a safer night and journey home.'} />
    {type === 'assistant' ? <>
      <Card c={c} bg={c.blueSoft}>
        <Label color={c.ink} weight="900" size={17}>Ask about your safety</Label>
        <Label color={c.muted} size={13} style={{ marginTop: 8, lineHeight: 20 }}>This is a small offline guide, not an AI service or medical advice.</Label>
      </Card>
      <View style={{ marginTop: 15 }}>
        <Field c={c} label="Your question" value={question} onChangeText={setQuestion} placeholder="e.g. How can I get home?" />
        <Action c={c} title="Show advice" tone="blue" height={66} onPress={() => setAnswer(answerQuestion(question))} />
      </View>
      {answer ? <Card c={c} style={{ marginTop: 7 }}><Label color={c.ink} weight="900" size={16}>Suggested next step</Label>
        <Label color={c.ink} size={15} style={{ marginTop: 9, lineHeight: 23 }}>{answer}</Label></Card> : null}
    </> : FAQ.map((item, i) => <Pressable key={item.question} onPress={() => setChosen(i)} accessibilityRole="button"
      style={{ borderColor: i === chosen ? c.orange : c.border, borderWidth: i === chosen ? 2 : 1, backgroundColor: c.white, borderRadius: 14, padding: 17, marginBottom: 10 }}>
      <Label color={c.ink} size={17} weight="900">{item.question}</Label>
      {i === chosen ? <Label color={c.muted} size={14} style={{ lineHeight: 22, marginTop: 9 }}>{item.answer}</Label> : null}
    </Pressable>)}
    <View style={{ marginTop: 20 }}><Action c={c} title="Need help now" tone="red" onPress={onHelp} /></View>
  </View>;
}
