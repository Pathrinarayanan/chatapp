package com.example.chatapp.currentmood;

import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;

import com.example.chatapp.Model.Users;
import com.example.chatapp.chatReqAdapter;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;
import com.google.firebase.database.DataSnapshot;
import com.google.firebase.database.DatabaseError;
import com.google.firebase.database.DatabaseReference;
import com.google.firebase.database.FirebaseDatabase;
import com.google.firebase.database.ValueEventListener;

import java.util.ArrayList;
import java.util.List;

/** Lists the other users whose mood matches the one named by the subclass. */
public abstract class MoodListFragment extends Fragment {

    private RecyclerView list;
    private DatabaseReference usersRef;
    private ValueEventListener listener;

    protected abstract String mood();

    @Nullable
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container,
                             @Nullable Bundle savedInstanceState) {
        list = new RecyclerView(requireContext());
        list.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        list.setLayoutManager(new LinearLayoutManager(requireContext()));
        return list;
    }

    @Override
    public void onStart() {
        super.onStart();
        FirebaseUser me = FirebaseAuth.getInstance().getCurrentUser();
        if (me == null) return;
        final String myId = me.getUid();

        usersRef = FirebaseDatabase.getInstance().getReference("Users");
        listener = usersRef.addValueEventListener(new ValueEventListener() {
            @Override
            public void onDataChange(@NonNull DataSnapshot snapshot) {
                List<Users> matches = new ArrayList<>();
                for (DataSnapshot child : snapshot.getChildren()) {
                    Users user = child.getValue(Users.class);
                    if (user == null || user.getId() == null || user.getId().equals(myId)) continue;
                    if (mood().equals(user.getMood())) matches.add(user);
                }
                list.setAdapter(new chatReqAdapter(getContext(), null, matches, false));
            }

            @Override
            public void onCancelled(@NonNull DatabaseError error) {
            }
        });
    }

    @Override
    public void onStop() {
        super.onStop();
        if (listener != null) {
            usersRef.removeEventListener(listener);
            listener = null;
        }
    }
}
