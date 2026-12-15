package com.seedjido.golemlab.mixin;

import net.minecraft.core.BlockPos;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

@Mixin(targets = "net.minecraft.world.entity.raid.Raider$RaiderMoveThroughVillageGoal")
public interface BedGoalAccessor {
	@Accessor("poiPos")
	BlockPos golemlab$bed();
}
